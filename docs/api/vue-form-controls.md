---
description: The composables and functions of @atscript/vue-form for a control of your own - numbers, decimals, dates, pickers, menus and the focus.
package: "@atscript/vue-form"
outline: [2, 3]
framework: vue
counterpart: /api/react-form-controls
---

# Helpers for Your Own Controls (Vue)

These composables and functions of [`@atscript/vue-form`](/api/vue-form) do the hard part of an input, a picker or a dialog of your own. How to write such a component is in [Your Own Field Component](/forms/custom-components).

```vue
<script setup lang="ts">
import { useAsNumber, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<number | null | undefined>>();
const { displayValue, setFromInput } = useAsNumber({
  modelValue: () => props.model.value,
  onCommit: (value) => (props.model.value = value ?? (props.emptiedValue as null | undefined)),
});
</script>

<template>
  <input
    :id="inputId"
    :value="displayValue"
    :disabled="disabled"
    inputmode="numeric"
    @change="setFromInput(($event.target as HTMLInputElement).value)"
    @blur="onBlur"
  />
</template>
```

## Inputs

These composables read and write the value in the language of the user. Pass the props of a field component as functions, and write what `onCommit` gives you to `props.model.value`. For `null`, an emptied input, write `props.emptiedValue`: what that is depends on the field.

A text needs none: `v-model="model.value"`. In the browser, Vue writes nothing typed into the HTML of the page, so a password does not stand there.

### `useAsNumber()` {#useasnumber-options}

```typescript
function useAsNumber(opts: UseAsNumberOptions): UseAsNumberReturn;

interface UseAsNumberOptions {
  modelValue: () => string | number | null | undefined;
  /** Default: that of the app, with the country of the user. */
  locale?: () => string | undefined;
  /** For an amount: some countries write other separators in amounts. */
  currency?: () => string | undefined;
  /** A number, `null` for an empty input. */
  onCommit: (value: number | null) => void;
}

interface UseAsNumberReturn {
  /** For the input, with the decimal separator of the language. */
  displayValue: ComputedRef<string>;
  /** The same with a point. */
  rawValue: ComputedRef<string>;
  /** Takes the text of the input. */
  setFromInput: (raw: string) => void;
  decimalSeparator: ComputedRef<string>;
  thousandsSeparator: ComputedRef<string>;
  /** All signs that may group the thousands in a typed text: `"’'"` in Switzerland. */
  groupSigns: ComputedRef<string>;
}
```

A number in one input. A field that stores a decimal keeps a text: take `useAsDecimalInput()` for it.

### `useAsDecimalInput()` {#useasdecimalinput-options}

```typescript
function useAsDecimalInput(opts: UseAsDecimalInputOptions): UseAsDecimalInputReturn;

/** All of `useAsDecimal()` too. */
interface UseAsDecimalInputReturn extends UseAsDecimalReturn {
  /** `<input type="text" v-bind="inputProps" />` */
  inputProps: ComputedRef<AsDecimalInputProps>;
}

interface AsDecimalInputProps {
  value: string;
  onInput: (event: Event) => void;
  onKeydown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: () => void;
}
```

A decimal in one input, without losing a digit: a value that is a text stays a text, and an empty one becomes a text. The text stays as typed (`10.` on the way to `10.7`) until the focus leaves, then it is `1,234.50`. The arrow keys step it by 1.

#### `UseAsDecimalInputOptions`

It has the options of [`UseAsDecimalOptions`](#useasdecimal), and:

| Option             | Default | Meaning                                                       |
| ------------------ | ------- | ------------------------------------------------------------- |
| `prefix`, `suffix` | —       | Functions: a pasted text may have them                        |
| `readonly`         | —       | A function: while it returns `true`, no key changes the value |
| `onBlur`           | —       | The focus has left                                            |

### `useAsDecimal()` {#useasdecimal}

```typescript
function useAsDecimal(opts: UseAsDecimalOptions): UseAsDecimalReturn;

interface UseAsDecimalReturn {
  /** Decimals to show and to take: more than declared, when the value has more. */
  scale: ComputedRef<number>;
  storageScale: ComputedRef<number>;
  decimalSeparator: ComputedRef<string>;
  thousandsSeparator: ComputedRef<string>;
  /** All signs that may group the thousands in a typed text: `"’'"` in Switzerland. */
  groupSigns: ComputedRef<string>;
  /** `1,234.50` */
  displayValue: ComputedRef<string>;
  /** `1234.50` */
  rawValue: ComputedRef<string>;
  /** For two inputs. */
  parts: ComputedRef<{ sign: "" | "-"; integer: string; decimal: string }>;
  /** Takes a whole text, or the two parts. */
  setFromInput: (raw: string) => void;
  setFromParts: (sign: "" | "-", integer: string, decimal: string) => void;
}
```

The value of a decimal, for an input of your own.

#### `UseAsDecimalOptions`

| Option         | Default                                                              | Meaning                                                                                                                              |
| -------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `modelValue`   | required                                                             | `() => props.model.value`                                                                                                            |
| `onCommit`     | required                                                             | Gets the new value, a text if it was one, `null` for an empty input                                                                  |
| `scale`        | `storageScale`, else 2                                               | `() => props.scale`. When it becomes smaller, for a currency with fewer decimals, the value is cut, not rounded, and committed again |
| `storageScale` | —                                                                    | `() => props.precisionScale`: decimals that the database stores                                                                      |
| `locale`       | that of the app, with the [country of the user](/guide/i18n#country) | A function                                                                                                                           |
| `currency`     | —                                                                    | `() => props.currencyCode`. Some countries write other separators in amounts                                                         |

### `useAsDualInput()` {#useasdualinput}

```typescript
function useAsDualInput(opts: UseAsDualInputOptions): UseAsDualInputReturn;

interface UseAsDualInputReturn {
  /** The refs of the input before the separator, and of the one after it. */
  integerInput: Ref<HTMLInputElement | null>;
  decimalInput: Ref<HTMLInputElement | null>;
  /** What they show. */
  integerDisplay: ComputedRef<string>;
  decimalDisplay: ComputedRef<string>;
  /** One of them has the focus. */
  focusActive: Ref<boolean>;
  /** Their events. `onBlurAll` is for both. */
  onIntegerFocus: (e?: FocusEvent) => void;
  onIntegerInput: (e: Event) => void;
  onIntegerKeydown: (e: KeyboardEvent) => void;
  onIntegerPaste: (e: ClipboardEvent) => void;
  onDecimalFocus: (e?: FocusEvent) => void;
  onDecimalInput: (e: Event) => void;
  onDecimalKeydown: (e: KeyboardEvent) => void;
  onDecimalPaste: (e: ClipboardEvent) => void;
  onBlurAll: (e: FocusEvent) => void;
}
```

A decimal in two inputs that behave like one, as in `<AsDecimal>`: arrow keys and a typed separator go from one to the other, and a pasted number is split. It works on top of `useAsDecimal()`.

#### `UseAsDualInputOptions`

| Option                                           | Default  | Meaning                                                                             |
| ------------------------------------------------ | -------- | ----------------------------------------------------------------------------------- |
| `scale`, `decimalSeparator`, `parts`, `rawValue` | required | Functions that return what `useAsDecimal()` has                                     |
| `setFromParts`, `setFromInput`                   | required | Those of `useAsDecimal()`                                                           |
| `thousandsSeparator`                             | —        | A function: `groupSigns` of `useAsDecimal()`. It is needed to read a pasted `1,234` |
| `prefix`, `suffix`                               | —        | Functions: a pasted text may have them                                              |
| `readonly`                                       | —        | A function: while it returns `true`, no key changes the value                       |
| `onBlur`                                         | —        | The focus has left both inputs                                                      |

### `useAsDate()` {#useasdate-options}

```typescript
function useAsDate(opts: UseAsDateOptions): UseAsDateReturn;

interface UseAsDateOptions {
  modelValue: () => string | number | null | undefined;
  kind: "date" | "datetime" | "time";
  /** `field.prop`: whether it stores a text or a timestamp. Without it the value decides. */
  prop?: TAtscriptAnnotatedType;
  /** `null` for an empty input. */
  onCommit: (value: number | string | null) => void;
}

interface UseAsDateReturn {
  /** The `type` and the `value` of the input. */
  inputType: "date" | "datetime-local" | "time";
  displayValue: ComputedRef<string>;
  /** Takes the text of the input. */
  setFromInput: (raw: string) => void;
}
```

Writes a date as the field stores it: milliseconds for a number, `YYYY-MM-DD` for `string.day` and `string.date`, an ISO time for `string.isoDate`. A time of day is the text `HH:mm`. Dates are in the time zone of the user.

### `useAsTriStateCheckbox()` {#useastristatecheckbox}

```typescript
function useAsTriStateCheckbox(options: UseAsTriStateCheckboxOptions): UseAsTriStateCheckboxReturn;

interface UseAsTriStateCheckboxOptions {
  modelValue: () => boolean | undefined;
  onCommit: (value: boolean) => void;
}

interface UseAsTriStateCheckboxReturn {
  checked: ComputedRef<boolean>;
  indeterminate: ComputedRef<boolean>;
  /** The `ref` of the input. It is needed for the third state. */
  inputRef: Ref<HTMLInputElement | null>;
  onChange: (e: Event) => void;
}
```

A checkbox for a value that may be missing: it is then neither checked nor unchecked. A click writes `true` or `false`, never `undefined`.

## Pickers

There is no composable for the keyboard of a list or for tags. Use the [combobox of Reka UI](https://reka-ui.com/docs/components/combobox), as `<AsRef>` does, or `<AsRef>` with its [slots](/api/vue-form#asref-slots).

### `useAsValueHelp()` {#useasvaluehelp}

```typescript
function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn;

interface UseAsValueHelpReturn {
  /** `"error"`: the user may not read the dictionary. Show a text input. */
  status: Ref<"loading" | "ready" | "error">;
  /** What the dictionary has: its keys, label and description. */
  resolved: ShallowRef<ResolvedValueHelp | null>;
  /** Write it to search, after a pause in typing. */
  searchText: Ref<string>;
  results: ShallowRef<Record<string, unknown>[]>;
  searching: Ref<boolean>;
  /** `results` do not belong to the typed text yet: a search is due or runs. */
  pending: ComputedRef<boolean>;
  /** The last search was not answered, so there are no `results`. `true` until one is. */
  failed: Ref<boolean>;
  /** It has `failed` because there is no connection. */
  isOffline: Ref<boolean>;
  /** Searches at once, when `pending` and no search runs, or when it has `failed`. */
  searchNow: () => void;
  /** Asks for the first rows. Only needed outside of a component. */
  kickoff: () => Promise<void>;
  scope: ComputedRef<ValueHelpScope>;
  /** Writes the value of a row, and the fields that it fills. */
  selectItem: (item: Record<string, unknown>) => void;
  /** Writes a value without a row, and empties what the last pick has filled. */
  commitValue: (value: unknown) => void;
  /** Writes `value`, empties the search and what the last pick has filled. */
  clear: (value?: unknown) => void;
}
```

The dictionary of a reference, for a picker of your own. Always pick with `selectItem()`: writing the model fills no other fields. Tell the user when a search has `failed`, or an empty list looks like "nothing found". Offer `searchNow()` to try again. Guide: [Dropdowns and Picker Dialogs](/forms/reference-lists).

#### `UseAsValueHelpOptions`

| Option     | Default                     | Meaning                                                                                                                                      |
| ---------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `info`     | required                    | `valueHelp` of the props                                                                                                                     |
| `model`    | required                    | `model` of the props                                                                                                                         |
| `onBlur`   | required                    | That of the props: a pick validates the field with it                                                                                        |
| `open`     | —                           | A ref that says whether the list shows. When a field that narrows the list changes, an open one searches at once, a closed one when it opens |
| `limit`    | `20`                        | Rows in one search                                                                                                                           |
| `readonly` | —                           | A function: while it returns `true`, no rows are asked for                                                                                   |
| `position` | the place of the component  | `position` from [`useAsField()`](/api/vue-form#useasfield), so that a picker of your own markup asks nothing while its field is hidden       |
| `hidden`   | whether the field is hidden | A function: while it returns `true`, nothing is asked for                                                                                    |

A column or a fill that the user may not read is left out, and development names it in the console.

## Controls of several parts {#helpers-for-controls}

### `useAsGroupUse()` {#useasgroupuse}

```typescript
function useAsGroupUse(onLeave: (() => void) | undefined): UseAsGroupUseReturn;

interface UseAsGroupUseReturn {
  /** For the element around the inputs: `<div v-bind="groupProps">`. */
  groupProps: AsGroupUseProps;
}

interface AsGroupUseProps {
  onFocusCapture: (event: FocusEvent) => void;
  onBlurCapture: (event: FocusEvent) => void;
  onMousedown: (event: MouseEvent) => void;
  onChange: (event: Event) => void;
}
```

For several inputs that make one value, such as a group of checkboxes: calls `onLeave` once the user has left all of them. Pass the `onBlur` of your props: `useAsGroupUse(() => props.onBlur())`.

### `useAsDropdown()` {#useasdropdown}

```typescript
function useAsDropdown(containerRef: Ref<HTMLElement | null>): {
  isOpen: Ref<boolean>;
  toggle: () => void;
  close: () => void;
  /** Runs `callback`, then closes. */
  select: (callback: () => void) => void;
};
```

A menu below a button. A press outside or Escape closes the menu alone. `containerRef` is the element around the button and the menu.

## Focus {#focus}

Only inputs, selects and textareas are focused, no buttons and checkboxes, unless it says so. A picker that gets the focus this way does not open its list.

```typescript
/** For a dialog that has opened: the first field to edit, else the submit button. */
function focusFirstField(dialog: HTMLElement | null | undefined): void;

/** Call it as a dialog opens; the function it returns gives the focus back. */
function rememberFocus(opener?: Element | null): () => void;
```

- **`focusFirstField()`** waits for a picker that is loading. It passes over one that holds a value, unless there is no other field. In a form that is only read it takes the first button. It moves the focus only when the dialog itself or nothing has it.
- **`rememberFocus()`** gives the focus to `opener`, else to what had it. Safari gives a clicked button no focus, so pass the button there. For an entry of a menu that is gone, the button of the menu gets it.

Guides: [A dialog of your own](/forms/own-ui#a-dialog-of-your-own), [Your Own Array, Union or Tuple](/forms/own-structures).

### `useAsBusyFocus()` {#useasbusyfocus-root-busy}

```typescript
function useAsBusyFocus(
  root: () => HTMLElement | null | undefined,
  busy: () => boolean | undefined,
): void;
```

Keeps the focus in an element while it is locked, for a form of your own that is `inert` while it saves. Call it in the setup.

### `useAsFocusFirstAfter()` and others {#useasfocusfirstafter}

```typescript
/** Runs an action, then focuses the first input in `scope`. */
function focusFirstAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** The same for the first input that was not there before. */
function focusNewFocusableAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** Both for the element of a template ref. */
function useAsFocusFirstAfter(onToggleOptional?: (enabled: boolean) => void): {
  rootRef: Ref<HTMLElement | null>;
  runAndFocus: (action: () => void, ticks?: number) => void;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
  /** Switches the optional field on, and focuses its input. */
  enableOptional: () => void;
};

/** The same with an action that opens the section at `path` too. */
function useAsOptionalAddFlow(options: UseAsOptionalAddFlowOptions): UseAsOptionalAddFlowReturn;

interface UseAsOptionalAddFlowOptions {
  path: () => string | undefined;
}

interface UseAsOptionalAddFlowReturn {
  /** For `runAndFocusNew()` of `<AsCollapsible>`. */
  composeAction: (action: () => void) => () => void;
  runAndFocusNew: (
    scope: () => HTMLElement | null | undefined,
    action: () => void,
    ticks?: number,
  ) => Promise<void>;
}
```

For a button that brings in fields, such as "Add address". `ticks` is after how many updates of the page the fields are there. Default `1`, and `2` for `runAndFocusNew()` of `useAsOptionalAddFlow()`, where a section has to open first.

### `removeRowKeepingFocus()` {#removerowkeepingfocus}

```typescript
function removeRowKeepingFocus(
  remove: () => void,
  index: number,
  targets: RowFocusTargets,
): Promise<void>;

/** Functions that return the elements of your list. */
interface RowFocusTargets {
  rows: () => readonly (Element | undefined)[];
  removeButton: (row: Element) => HTMLElement | null | undefined;
  addButton: () => HTMLElement | null | undefined;
}
```

When a row is removed, its button is gone with the focus. This runs `remove`, then focuses the remove button of the next row, else that of the row before, else the "Add" button. Guide: [A whole list](/forms/own-structures#an-array).

### `selectOnFocus()` {#selectonfocus}

```typescript
function selectOnFocus(event: { readonly target: EventTarget | null }): void;
```

For an input that is replaced more often than edited, such as a number: `<input @focus="selectOnFocus" />` selects its text, and the first click leaves it selected.
