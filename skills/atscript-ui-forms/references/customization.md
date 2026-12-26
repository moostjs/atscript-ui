# A field component of your own

Colors, spacing, icons: skill `atscript-ui-styles`. Another built-in input: `@ui.form.type` ([fields.md](fields.md)). Title, message, submit button: [forms.md](forms.md#around-the-fields). Objects, lists, unions: [container-components.md](container-components.md).

| For                  | Register                                                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| one field            | `@ui.form.component 'note'` and `components={{ note: NoteInput }}` / `:components="{ note: NoteInput }"`. Above an interface: each field of that type |
| all fields of a kind | `types = { ...createDefaultTypes(), date: CalendarInput }`. `text`, `textarea` and `password` are three kinds                                         |

Make both maps outside of the component. A component gets everything about its field as props.

## Example

Vue:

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

React:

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

`<AsFieldShell>` brings the label, description, error or hint, star, bar of a changed field, and the buttons to unset or remove. Pass it the props of the field as they are and nothing else: other ones can land in the HTML.

## What the control has to do

| Prop                                                                                                                                                   | Do                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value: Vue `model.value`, React `value` and `onChange(next)`                                                                                           | show it (`undefined` and `null` are possible), write the new one                                                                                              |
| `emptiedValue`                                                                                                                                         | write this when the user empties the control, never `""` or `null` of your own                                                                                |
| `onBlur`                                                                                                                                               | call it when the focus leaves the **whole** control: rules run, and the form reports the change                                                               |
| `disabled`, `readonly`                                                                                                                                 | let nothing change; the form does not refuse a write                                                                                                          |
| `inputId`, `ariaDescribedBy`, `required`, `error`                                                                                                      | as in the example: label, message and screen reader need them                                                                                                 |
| `options`                                                                                                                                              | `optKey`, `optLabel`, `optDescription` for the list, `groupOptions(options)` for one with headings, **store `optionValue(option)`**: the key is always a text |
| `placeholder`, `maxLength`, `autocomplete`, `prefix`, `suffix`, `currencyCode`, `unitCode`, `scale`, `precisionScale`, `path`, `arrayIndex`, `isDirty` | what the annotations and the form say                                                                                                                         |
| the name in `@ui.form.attr 'rows', '6'`                                                                                                                | arrives as one more prop, a text                                                                                                                              |

- **Vue: declare all props** with `defineProps<TAsComponentProps<…>>()`; an undeclared one lands in the HTML.
- Lists and objects: write a new one, `[...tags, tag]`.
- Several elements next to each other in the frame: set their widths yourself; a single one fills the row.
- Parts of the frame: Vue slots `header`, `after-input`, `status`; React `renderHeader`, `afterInput`, `renderStatus`. `hideEmptyPlaceholder` shows the control in place of "Not set".

**Several inputs, one value** (radio buttons, checkboxes): take real inputs. Replace the label by `<span id={inputId} className="as-field-label">` in the header, and name the group with `role="radiogroup"` and `aria-labelledby={inputId}`: a click on a `<label>` would choose the first one. `name` of radio buttons is `path`, as `name` is the same in each row of a list. Radio buttons ignore `readonly`: disable all but the chosen one. For checkboxes call `onBlur` once with `const { groupProps } = useAsGroupUse(…)` on the element around them: Vue `useAsGroupUse(() => props.onBlur())` and `v-bind="groupProps"`, React `useAsGroupUse(props.onBlur)` and `{...groupProps}`.

**Without the frame** (a sum, a picture) three things are yours: the class (`props.class` / `className`), the style, and `hidden`. Without the class the field loses its width.

```vue
<p v-show="!hidden" :class="props.class" :style="props.style">To pay: {{ displayText() }}</p>
```

`displayText()` is the value as a read-only field shows it: "Yes", a label, a customer's name. It may ask the server, so call it only where it shows. In React: `useTracked(props.displayText)`.

## Numbers, dates, passwords

| For                         | Vue                                                                                                                                                                                      | React                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| number                      | `const { displayValue, setFromInput } = useAsNumber({ modelValue: () => props.model.value, onCommit: (n) => (props.model.value = n ?? props.emptiedValue) })`, on `:value` and `@change` | `<input {...useAsNumberInput(props).inputProps} />`   |
| `decimal`, one input        | `const { inputProps } = useAsDecimalInput({ modelValue, onCommit, scale: () => props.scale, storageScale: () => props.precisionScale })`, `v-bind="inputProps"`                          | `useAsDecimalInput(props).inputProps`                 |
| `decimal`, two inputs       | `useAsDecimal` with `useAsDualInput`                                                                                                                                                     | `useAsDecimal(props)`: `integerProps`, `decimalProps` |
| date                        | `const { inputType, displayValue, setFromInput } = useAsDate({ kind: "date", prop: props.field?.prop, modelValue, onCommit })`                                                           | `useAsDate({ ...props, kind: "date" }).inputProps`    |
| boolean that may be missing | `useAsTriStateCheckbox({ modelValue, onCommit })`                                                                                                                                        | `useAsTriStateCheckbox(props)`                        |
| select the text at focus    | `@focus="selectOnFocus"`                                                                                                                                                                 | `onFocus={selectOnFocus}`                             |
| language, built-in texts    | `useAsLocale()`: `locale`, `t`                                                                                                                                                           | the same                                              |

- In Vue `onCommit(null)` means emptied: write `emptiedValue`.
- Never `type="number"` with `Number(…)` for a `decimal`: it is a text, and the form refuses a number.
- **A password or one-time code must not stand in the HTML.** Vue: `v-model`, never `:value`. React: `useAsTextInput(value, write, props)` with the props of the field as the third argument.

## Read and fill other fields

Vue `const { siblingValue, setSibling, getValueAt, setValueAt } = useAsData()`; `const city = siblingValue<string>("city")` is a ref. React `const [city, setCity] = useAsSibling<string>("city")`, by path `useAsValueAt("shipTo.city")`.

- "Sibling" is the field in the same object or the same row of a list.
- A write counts as an edit: checked, tracked, reported. Write only fields of the type.
- After an `await` look again whether the value is still the one you asked for: the user may have typed on.
- A pick that fills fields needs no code: `@ui.valueHelp.fill` ([pickers.md](pickers.md)).

## A value that is not in the type

"I accept the terms" takes part in the submit and the reset, but is not in the submitted data. Send and check it yourself. The component stands inside the form, for example in the slot `form.after` / `renderAfter`.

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
  <label><input v-model="model" type="checkbox" @blur="onBlur" /> I accept the terms</label>
  <em v-if="error" role="alert">{{ error }}</em>
</template>
```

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
    <>
      <label>
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          onBlur={onBlur}
        />{" "}
        I accept the terms
      </label>
      {error && <em role="alert">{error}</em>}
    </>
  );
}
```

The same call adds a rule to a field of the type: give its path, read and write its value, and leave `resetValue` out.

## Pickers

First look whether `AsRef` with a button of yours is enough ([pickers.md](pickers.md#other-looks)). Else `useAsValueHelp` has the rows of the other table:

```vue
<!-- src/CustomerPicker.vue -->
<script setup lang="ts">
import { AsFieldShell, useAsValueHelp, type TAsComponentProps } from "@atscript/vue-form";
import { valueHelpRowText } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const { resolved, results, searchText, failed, selectItem, clear } = useAsValueHelp({
  info: props.valueHelp!,
  model: props.model,
  onBlur: props.onBlur,
  readonly: () => !!(props.disabled || props.readonly),
});
</script>

<template>
  <AsFieldShell v-bind="$props">
    <div>
      <p>{{ displayText() || "Nobody yet" }}</p>
      <template v-if="!disabled && !readonly">
        <button v-if="model.value != null" type="button" @click="clear(emptiedValue)">Clear</button>
        <input :id="inputId" v-model="searchText" type="search" @keydown.enter.prevent />
        <p v-if="failed" role="alert">The search failed.</p>
        <ul v-if="resolved">
          <li v-for="row in results" :key="resolved.primaryKeys.map((key) => row[key]).join()">
            <button type="button" @click="selectItem(row)">
              {{ valueHelpRowText(resolved, row).label }}
            </button>
          </li>
        </ul>
      </template>
    </div>
  </AsFieldShell>
</template>
```

- **React:** `useAsValueHelp({ info: props.valueHelp!, value, onChange, onBlur })` with the same names; search with `search(text)`. For an input with a list below it take `useAsRefPicker(props)` for the data and `useAsPicker` for keyboard and ARIA: [react-own-ui.md](react-own-ui.md#a-picker).
- **Pick with `selectItem(row)`**, empty with `clear(emptiedValue)`. Writing the value alone fills no other fields.
- Key of a row: all its primary keys. Never look a row up by the stored value: several rows can hold it.
- `failed`: tell the user and offer `searchNow()`, else an empty list looks like "nothing found". `status` is `"error"` when the user may not read the table: show a plain input.
- While a list below an input is open, Enter must not submit the form, nor pick a row of an earlier text: while `pending` (Vue: a ref) call `searchNow()` instead.
