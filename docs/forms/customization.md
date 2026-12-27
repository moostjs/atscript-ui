---
description: What you can replace in a form and where - the input of one field or of all fields of a kind, the title, the error message and the submit button, or the whole layout.
---

# What You Can Replace

A form works as it is. This page shows how to put your own parts in, from one input to the whole layout. The rest keeps working around them: rules, errors, change tracking.

| You want                                                   | Take                                                                                                     |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| other colors, spacing, icons                               | the [theme](/styling/theme). Try it out in the [Theme Builder](https://vunor.atscript.dev/theme-builder) |
| another look of one part, such as the submit button        | [its style](/styling/shortcuts#overriding-a-built-in-as-shortcut)                                        |
| another one of our inputs, a textarea for a text           | [`@ui.form.type`](./field-types#take-another-input)                                                      |
| your own input for one field                               | [`components`](#one-field), on this page                                                                 |
| your own input for all texts, or all dates                 | [`types`](#all-fields-of-a-kind), on this page                                                           |
| your own title, error message, submit button               | [around the fields](#around-the-fields), on this page                                                    |
| an address on one line, tabs                               | [Components That Hold Fields](./container-components)                                                    |
| your own list, or your own choice between card and invoice | [Your Own Array, Union or Tuple](./own-structures)                                                       |
| your own place for each field                              | [A Form in Your Own Layout](./own-ui)                                                                    |
| no element of ours, for example for a design system        | [with Vue](./own-ui-vue), [with React](./own-ui-react)                                                   |

## One field

`@ui.form.component` gives the field a name of your choice, and `components` says which component has this name:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Product'
    product: string

    @meta.label 'Ribbon'
    @ui.form.component 'ribbon'
    ribbon?: 'crimson' | 'seagreen' | 'navy'
}
```

::: vue

```vue
<!-- src/OrderForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import RibbonPicker from "./RibbonPicker.vue";
import { Order } from "./order.as";

const types = createDefaultTypes();
const components = { ribbon: RibbonPicker };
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
import { RibbonPicker } from "./ribbon-picker";
import { Order } from "./order.as";

const types = createDefaultTypes();
const components = { ribbon: RibbonPicker };

export function OrderForm() {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} components={components} />;
}
```

Make both maps outside of your component.

:::

How to write `RibbonPicker` is in [Your Own Field Component](./custom-components#a-control-of-several-elements). It can stand in a list and in a variant of a union too. Above an interface, the annotation is for each field of that type.

If `components` has no such name, the form shows the usual input, and the console names it in development.

## All fields of a kind

`types` has a component for each kind of field: `text`, `number`, `date`, `select` and [so on](./field-types#a-narrow-type-map). Replace one, and every field of this kind has yours:

::: vue

```ts
// src/form-types.ts
import { createDefaultTypes } from "@atscript/vue-form";
import CalendarInput from "./CalendarInput.vue";

export const types = { ...createDefaultTypes(), date: CalendarInput };
```

:::

::: react

```ts
// src/form-types.ts
import { createDefaultTypes } from "@atscript/react-form";
import { CalendarInput } from "./calendar-input";

export const types = { ...createDefaultTypes(), date: CalendarInput };
```

:::

- Keep one map for the whole app, and all forms look alike.
- `text` is not `textarea` and not `password`: each is a kind of its own.
- The names in `types` are ours. For a name of your own, take `components` and `@ui.form.component`.

### The button of an action {#action-button}

The kind `action` is the button of a [`ui.action`](./actions). Yours gets the name and the text of the action:

::: vue

```vue
<!-- src/ActionButton.vue -->
<script setup lang="ts">
import type { TAsComponentEmits, TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps>();
const emit = defineEmits<TAsComponentEmits>();
</script>

<template>
  <div v-show="!hidden" :class="props.class" :style="props.style">
    <button
      v-if="formAction"
      type="button"
      :disabled="disabled"
      @click="emit('action', formAction.id)"
    >
      {{ formAction.label }}
    </button>
  </div>
</template>
```

:::

::: react

```tsx
// src/action-button.tsx
import type { AsComponentProps } from "@atscript/react-form";

export function ActionButton(props: AsComponentProps) {
  const { formAction, onAction, disabled, hidden, className, style } = props;
  if (!formAction || hidden) return null;
  return (
    <div className={className} style={style}>
      <button type="button" disabled={disabled} onClick={() => onAction(formAction.id)}>
        {formAction.label}
      </button>
    </div>
  );
}
```

:::

## Around the fields

::: picture
![A form with dashed boxes. Above the title: header, before. Below the fields: after, error, submit, footer.](/pictures/forms-places.webp)

The places for your own parts.

:::

::: vue

`<AsForm>` has a slot for each part around the fields:

| Slot            | Stands                                       | Gets too             |
| --------------- | -------------------------------------------- | -------------------- |
| `#form.header`  | at the top                                   |                      |
| `#form.before`  | before the title and the fields              |                      |
| `#form.after`   | after the fields                             |                      |
| `#form.error`   | in place of the error message of the form    | `message`, `dismiss` |
| `#form.submit`  | in place of the submit button                | `text`               |
| `#form.footer`  | at the bottom                                |                      |
| `#form.loading` | over the form while [`loading`](#hide-props) |                      |

:::

::: react

`<AsForm>` has a prop for each part around the fields. Each is a function that returns your markup:

| Prop            | Stands                                       | Gets too             |
| --------------- | -------------------------------------------- | -------------------- |
| `renderHeader`  | at the top                                   |                      |
| `renderBefore`  | before the title and the fields              |                      |
| `renderAfter`   | after the fields                             |                      |
| `renderError`   | in place of the error message of the form    | `message`, `dismiss` |
| `renderSubmit`  | in place of the submit button                | `text`               |
| `renderFooter`  | at the bottom                                |                      |
| `renderLoading` | over the form while [`loading`](#hide-props) |                      |

:::

### What your part gets {#slots-the-slotprops-bag}

::: vue

Each slot gets what the form knows: `title`, `description`, `data`, `errors`, `hiddenErrors`, `disabled` (of the submit button), `isDirty`, and the functions `submit`, `action`, `reset`, `revert`. [All of them](/api/vue-form#useasform-options).

```vue
<!-- src/OrderPage.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef } from "@atscript/vue-form";
import { types } from "./form-types";
import { Order } from "./order.as";

const { def, formData } = createAsFormDef(Order);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" hide-root-title>
    <template #form.header="{ title }">
      <h1>{{ title ?? "Order" }}</h1>
    </template>
    <template #form.submit="{ text, disabled, reset }">
      <button type="button" @click="reset()">Start again</button>
      <button type="submit" :disabled="disabled">{{ text }}</button>
    </template>
  </AsForm>
</template>
```

:::

::: react

Each function gets what the form knows: `title`, `description`, `data`, `errors`, `hiddenErrors`, `submitDisabled`, `isDirty`, the `form` itself, and its functions `submit`, `action`, `reset`, `revert`. [All of them](/api/react-form#useasformstate-select-form).

```tsx
// src/order-page.tsx
import { AsForm, useAsFormDef } from "@atscript/react-form";
import { types } from "./form-types";
import { Order } from "./order.as";

export function OrderPage() {
  const { def, formData } = useAsFormDef(Order);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      hideRootTitle
      renderHeader={({ title }) => <h1>{title ?? "Order"}</h1>}
      renderSubmit={({ text, submitDisabled, reset }) => (
        <>
          <button type="button" onClick={() => void reset()}>
            Start again
          </button>
          <button type="submit" disabled={submitDisabled}>
            {text}
          </button>
        </>
      )}
    />
  );
}
```

The functions may be written in place. Hooks belong into a component that the function returns.

:::

- **The message of the form** names the errors of fields that are not on the page, too. Yours has to do the same: see [Your own banner](./errors#your-own-banner).
- **Every button that does not submit needs `type="button"`.**

## Leave parts out {#hide-props}

:::: vue

| Prop              | What it does                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| `hide-root-title` | no title, when your page or dialog shows it already. The `@meta.description` stays                      |
| `hide-submit`     | no submit button, for one [outside of the form](./actions#customising-the-submit-button)                |
| `loading`         | the form cannot be used or submitted, and shows that it is busy: [while a request runs](./form-control) |

::: warning An empty slot hides nothing
With an empty `<template #form.submit />` the usual button shows. Take `hide-submit`.
:::

::::

::: react

| Prop            | What it does                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------- |
| `hideRootTitle` | no title, when your page or dialog shows it already. The `@meta.description` stays                      |
| `hideSubmit`    | no submit button, for one [outside of the form](./actions#customising-the-submit-button)                |
| `loading`       | the form cannot be used or submitted, and shows that it is busy: [while a request runs](./form-control) |

:::

## Next steps

- [Your Own Field Component](./custom-components)
- [Components That Hold Fields](./container-components)
- [A Form in Your Own Layout](./own-ui)
