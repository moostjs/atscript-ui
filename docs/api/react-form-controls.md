---
description: The hooks and functions of @atscript/react-form for a control of your own - texts, numbers, decimals, dates, pickers, tags, menus and the focus.
package: "@atscript/react-form"
outline: [2, 3]
framework: react
counterpart: /api/vue-form-controls
---

# Helpers for Your Own Controls (React)

These hooks and functions of [`@atscript/react-form`](/api/react-form) do the hard part of an input, a picker or a dialog of your own. How to write such a component is in [Your Own Field Component](/forms/custom-components).

```tsx
import { useAsNumberInput, type AsComponentProps } from "@atscript/react-form";

export function QuantityInput(props: AsComponentProps<number>) {
  const { inputProps } = useAsNumberInput(props);
  return <input {...inputProps} id={props.inputId} disabled={props.disabled} inputMode="numeric" />;
}
```

## Inputs

These hooks take the props of a field component and return the props of an `<input>`: `<input {...useAsNumberInput(props).inputProps} />`. In an input with a `ref` of your own, call both refs.

### `useAsTextInput()` {#useastextinput}

```typescript
function useAsTextInput(
  value: string | number | null | undefined,
  onText: (text: string, event: Event) => void,
  options?: UseAsTextInputOptions,
): UseAsTextInputReturn;

interface UseAsTextInputOptions {
  /** `type` and `autocomplete` of the props: they tell a secret. */
  type?: string | undefined;
  autocomplete?: string | undefined;
}

interface UseAsTextInputReturn {
  inputProps: AsTextInputProps;
}

interface AsTextInputProps {
  /** Not there for a password or a one-time code. */
  value?: string | number | undefined;
  ref: RefCallback<HTMLInputElement | HTMLTextAreaElement>;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onCompositionEnd: (event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}
```

::: warning Pass the props of the field for a password
React writes the `value` of an input into the HTML of the page, where a script that records it can read it. With `options`, a password (`type` is `"password"`) and a code (`autocomplete` is `one-time-code`, `current-password` or `new-password`) stay out of it. `<AsInput>` does this.
:::

Also for a `<textarea>`. While the user composes a character, such as a Japanese one, `onText` waits until it is finished.

### `useAsNumberInput()` {#useasnumberinput}

```typescript
/** `FieldOfText`: for a value that is a text, `field` is required. */
function useAsNumberInput<V = number | string | null>(
  options: UseAsNumberInputOptions<V> & FieldOfText<V>,
): UseAsNumberInputReturn;

interface UseAsNumberInputReturn {
  inputProps: AsNumberInputProps;
}

interface AsNumberInputProps extends AsTextInputProps {
  onKeyDown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
}
```

A number in one `<input type="text">`, as the language of the user writes it. The text stays as typed (`10.` on the way to `10.7`) until the focus leaves.

#### `UseAsNumberInputOptions`

| Option              | Default     | Meaning                                                                                                                |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `value`, `onChange` | required    | The value, and what writes it                                                                                          |
| `field`             | —           | Whether it stores a number or the text of a decimal, `"12.50"`. Without it a number. A `value` that is a text needs it |
| `emptiedValue`      | `undefined` | What an emptied input writes                                                                                           |
| `prefix`, `suffix`  | —           | A pasted text may have them                                                                                            |
| `currencyCode`      | —           | For an amount: some countries write other separators in amounts                                                        |
| `readonly`          | `false`     | No key and no paste changes the value                                                                                  |
| `onBlur`            | —           | The focus has left                                                                                                     |

### `useAsDecimalInput()` {#useasdecimalinput}

```typescript
function useAsDecimalInput<V = number | string | null>(
  options: UseAsDecimalOptions<V>,
): UseAsDecimalInputReturn;

interface UseAsDecimalInputReturn {
  inputProps: AsNumberInputProps;
  /** How many decimals the input takes. */
  scale: number;
}
```

A decimal in one input, without losing a digit: a value that is a text stays a text, and an empty one becomes a text. Without the focus it shows `1,234.50`. The arrow keys step it by 1.

#### `UseAsDecimalOptions`

It has the options of `UseAsNumberInputOptions`, and:

| Option           | Default                  | Meaning                                                                |
| ---------------- | ------------------------ | ---------------------------------------------------------------------- |
| `scale`          | `precisionScale`, else 2 | Decimals to show and to take. A value that has more is shown with them |
| `precisionScale` | —                        | Decimals that the database stores                                      |

### `useAsDecimal()` {#useasdecimal}

```typescript
function useAsDecimal<V = number | string | null>(
  options: UseAsDecimalOptions<V>,
): UseAsDecimalReturn;

interface UseAsDecimalReturn {
  /** The input before the separator, and the one after it. */
  integerProps: AsNumberInputProps & AsDecimalPartProps;
  decimalProps: AsNumberInputProps & AsDecimalPartProps;
  /** With 0 there is no second input. */
  scale: number;
  decimalSeparator: string;
  isNegative: boolean;
  /** `1,234.50` */
  text: string;
}

interface AsDecimalPartProps {
  ref: RefCallback<HTMLInputElement>;
  onPaste: (event: ClipboardEvent) => void;
}
```

A decimal in two inputs that behave like one, as in `<AsDecimal>`: arrow keys and a typed separator go from one to the other, and a pasted number is split.

### `useAsDate()` {#useasdate}

```typescript
function useAsDate<V = number | string | null>(options: UseAsDateOptions<V>): UseAsDateReturn;

interface UseAsDateOptions<V> {
  value: V | undefined;
  onChange(value: V | undefined): void;
  kind: "date" | "datetime" | "time";
  /** Default `undefined`. */
  emptiedValue?: unknown;
  /** Whether it stores a text or a timestamp. Without it the value decides. */
  field?: { prop: TAtscriptAnnotatedType } | undefined;
}

interface UseAsDateReturn {
  inputProps: AsDateInputProps;
}

interface AsDateInputProps {
  type: "date" | "datetime-local" | "time";
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}
```

Writes a date as the field stores it: milliseconds for a number, `YYYY-MM-DD` for `string.day` and `string.date`, an ISO time for `string.isoDate`. A time of day is the text `HH:mm`. Dates are in the time zone of the user.

### `useAsTriStateCheckbox()` {#useastristatecheckbox}

```typescript
function useAsTriStateCheckbox(options: UseAsTriStateCheckboxOptions): UseAsTriStateCheckboxReturn;

interface UseAsTriStateCheckboxOptions {
  value: boolean | undefined;
  onChange(value: boolean | undefined): void;
}

interface UseAsTriStateCheckboxReturn {
  inputProps: {
    ref: RefObject<HTMLInputElement | null>;
    checked: boolean;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  };
  indeterminate: boolean;
}
```

A checkbox for a value that may be missing: it is then neither checked nor unchecked. A click writes `true` or `false`, never `undefined`.

## Pickers

### `useAsRefPicker()` {#useasrefpicker}

```typescript
function useAsRefPicker(options: UseAsRefPickerOptions): UseAsRefPickerReturn;

interface UseAsRefPickerReturn {
  /** `"none"`: no dictionary, or the user may not read it. Show a text input. */
  status: "loading" | "ready" | "none";
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  rows: readonly AsRefPickerRow[];
  searching: boolean;
  /** `rows` do not belong to the typed text yet: a search is due or runs. */
  pending: boolean;
  /** The last search was not answered, so there are no `rows`. `true` until one is. */
  failed: boolean;
  /** It has `failed` because there is no connection. */
  isOffline: boolean;
  /** Searches at once, when `pending` and no search runs, or when it has `failed`. */
  searchNow: () => void;
  selectedKey: string | undefined;
  /** What the input shows: the text of the value, or what is typed. */
  inputText: string;
  /** The user has typed: opens the list and searches. */
  type: (text: string) => void;
  /** What is typed. Empty once the list has closed. */
  searchText: string;
  scope: ValueHelpScope;
  clientFactory: ClientFactory | undefined;
  onFocus: () => void;
  onBlur: () => void;
  /** Writes the value of a row, and the fields that it fills. */
  selectItem: (row: Record<string, unknown>) => void;
  canClear: boolean;
  /** Empties the field and what the last pick has filled. */
  clear: () => void;
}

interface AsRefPickerRow {
  /** Several rows can hold the same value, so take this as the key. */
  key: string;
  code: string;
  label: string | undefined;
  description: string | undefined;
  /** For `selectItem()`. */
  row: Record<string, unknown>;
}
```

`<AsRef>` without its markup: the list, the search and the text of the input. `UseAsRefPickerOptions` are `value`, `onChange`, `onBlur`, `displayText`, `valueHelp`, `disabled`, `readonly` and `emptiedValue` of the props, so pass the props. Always pick with `selectItem()`: `onChange()` fills no other fields. Tell the user when a search has `failed`, or an empty list looks like "nothing found", and offer `searchNow()`. Guide: [Dropdowns and Picker Dialogs](/forms/reference-lists).

### `useAsPicker()` {#useaspicker}

```typescript
function useAsPicker<T>(options: UseAsPickerOptions<T>): UseAsPickerReturn<T>;

interface UseAsPickerReturn<T> {
  /** For the text input. It keeps the focus while the list is open. */
  inputProps: {
    role: AriaRole;
    autoComplete: "off";
    "aria-autocomplete": "list";
    "aria-expanded": boolean;
    "aria-controls": string | undefined;
    "aria-activedescendant": string | undefined;
    onKeyDown: (event: KeyboardEvent) => void;
  };
  /** For the element with the options, the one that scrolls. */
  listProps: {
    ref: RefObject<HTMLDivElement | null>;
    id: string;
    role: AriaRole;
    tabIndex: -1;
    "aria-multiselectable": true | undefined;
  };
  getOptionProps: (item: T, index: number) => AsPickerOptionProps;
  /** Marks the first option, when the search has changed. */
  markFirst: () => void;
  /** Marks the selected option, when the value was cleared. */
  markSelected: () => void;
}

interface AsPickerOptionProps {
  id: string;
  role: AriaRole;
  "aria-selected": boolean;
  /** For your CSS. */
  "data-state": "checked" | "unchecked";
  /** The marked option, which Enter picks. */
  "data-highlighted": "" | undefined;
  onMouseDown: (event: MouseEvent) => void;
  onPointerMove: () => void;
  onClick: () => void;
}
```

The keyboard and the ARIA attributes of an input with a list below it. You filter the options. `<AsPickerPopup>` places the list and closes it on a press outside.

#### `UseAsPickerOptions`

| Option                 | Default  | Meaning                                                                                                                                   |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `items`                | required | The options that show, in their order                                                                                                     |
| `getKey`               | required | `(item) => string`                                                                                                                        |
| `isSelected`           | required | `(item) => boolean`                                                                                                                       |
| `onPick`               | required | An option was clicked, or Enter pressed on the marked one                                                                                 |
| `open`, `onOpenChange` | required | Whether the list is open                                                                                                                  |
| `multiple`             | `false`  | Several can be picked: the list stays open                                                                                                |
| `pending`              | `false`  | The options do not belong to the typed text yet. **Say it when they come from a search**, or Enter picks the first one of an earlier text |
| `onEnter`              | —        | Enter has picked nothing: search now                                                                                                      |

A list that opens marks the selected option. Without one it marks none, or the first with `multiple`. So Enter changes nothing until the user has typed or moved the mark. While the list is open, Enter never submits the form.

```tsx fragment
const picker = useAsRefPicker(props);
const list = useAsPicker({
  items: picker.rows,
  getKey: (row) => row.key,
  isSelected: (row) => row.key === picker.selectedKey,
  onPick: (row) => picker.selectItem(row.row),
  open: picker.isOpen,
  onOpenChange: picker.setOpen,
  pending: picker.pending,
  onEnter: picker.searchNow,
});
```

### `useAsTags()` {#useastags}

```typescript
function useAsTags(options: UseAsTagsOptions): UseAsTagsReturn;

interface UseAsTagsOptions {
  value: (string | number)[] | undefined;
  onChange(value: (string | number)[] | undefined): void;
  /** Whether each tag may stand once only, and whether they are numbers. */
  field?: FormFieldDef | undefined;
  onBlur?: (() => void) | undefined;
}

interface UseAsTagsReturn {
  tags: readonly (string | number)[];
  /** The marked tag, which Backspace removes. */
  marked: number | undefined;
  remove: (index: number) => void;
  inputProps: {
    value: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
    onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
    onFocus: () => void;
    onBlur: () => void;
  };
}
```

[Tags](/forms/choices#tags) without markup. Enter, a comma or leaving the input adds the typed text. A pasted text is split at its commas. Backspace marks the last tag, then removes it.

### `useAsValueHelp()` {#useasvaluehelp}

```typescript
function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn;

interface UseAsValueHelpReturn {
  status: UseAsValueHelpStatus; // "loading" | "ready" | "error"
  /** What the dictionary has: its keys, label and description. */
  resolved: ResolvedValueHelp | null;
  searchText: string;
  /** Searches after a pause in typing. */
  search: (text: string) => void;
  results: readonly Record<string, unknown>[];
  searching: boolean;
  /** `results` do not belong to `searchText` yet: a search is due or runs. */
  pending: boolean;
  /** The last search was not answered, so there are no `results`. `true` until one is. */
  failed: boolean;
  /** It has `failed` because there is no connection. */
  isOffline: boolean;
  /** Searches at once, when `pending` and no search runs, or when it has `failed`. */
  searchNow: () => void;
  scope: ValueHelpScope;
  /** Writes the value of a row, and the fields that it fills. */
  selectItem: (item: Record<string, unknown>) => void;
  /** Writes a value without a row, and empties what the last pick has filled. */
  commitValue: (value: unknown) => void;
  /** Writes `value`, empties the search and what the last pick has filled. */
  clear: (value?: unknown) => void;
}
```

The dictionary alone, for a picker that is no list below an input.

#### `UseAsValueHelpOptions`

| Option              | Default  | Meaning                                                                                                                      |
| ------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `info`              | required | `valueHelp` of the props                                                                                                     |
| `value`, `onChange` | required | Those of the props                                                                                                           |
| `onBlur`            | —        | That of the props: a pick validates the field with it                                                                        |
| `open`              | `true`   | Whether the list shows. When a field that narrows the list changes, an open one searches at once, a closed one when it opens |
| `limit`             | `20`     | Rows in one search. Read once                                                                                                |
| `readonly`          | `false`  | Asks for no rows                                                                                                             |

A column or a fill that the user may not read is left out, and development names it in the console.

## Controls of several parts {#helpers-for-controls}

```typescript
/** An input with a list or chips: calls `onLeave` once the user has left all of it. */
function useAsControlUse(onLeave: (() => void) | undefined): UseAsControlUseReturn;

interface UseAsControlUseReturn {
  onInputFocus: () => void;
  onInputBlur: () => void;
  onListOpen: (open: boolean) => void;
  /** A press has changed the value, such as the × of a chip. */
  onEdited: () => void;
}

/** Several inputs that make one value: `<div {...useAsGroupUse(onBlur).groupProps}>`. */
function useAsGroupUse(onLeave: (() => void) | undefined): UseAsGroupUseReturn;

interface UseAsGroupUseReturn {
  groupProps: AsGroupUseProps;
}

interface AsGroupUseProps {
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
  onMouseDown: (event: MouseEvent) => void;
  onChange: (event: FormEvent) => void;
}

/** A menu below a button. A press outside or Escape closes the menu alone. */
function useAsDropdown<E extends HTMLElement = HTMLElement>(
  options?: UseAsDropdownOptions,
): UseAsDropdownReturn<E>;

interface UseAsDropdownOptions {
  /** Keeps the menu closed. */
  locked?: boolean | undefined;
}

interface UseAsDropdownReturn<E extends HTMLElement> {
  /** For the element around the button and the menu. */
  ref: RefObject<E | null>;
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
  /** Runs `callback`, then closes. */
  select: (callback: () => void) => void;
}

/** Calls `close` for a press outside, which then closes nothing else. */
function useAsOutsidePress(
  open: boolean,
  isInside: (target: EventTarget | null) => boolean,
  close: () => void,
): void;

/** Whether a key belongs to an input method that composes a character: ignore it. */
function isComposing(event: KeyboardEvent): boolean;
```

## Focus {#focus}

Only inputs, selects and textareas are focused, no buttons and checkboxes, unless it says so. A picker that gets the focus this way does not open its list.

```typescript
/** For a dialog that has opened: the first field to edit, else the submit button. */
function focusFirstField(dialog: HTMLElement | null | undefined): void;

/** Call it as a dialog opens; the function it returns gives the focus back. */
function rememberFocus(opener?: Element | null): () => void;

/** The same for `onCloseAutoFocus` of a Radix dialog. */
function useAsFocusReturn(open: boolean): (event?: Event) => void;

/** Keeps the focus in an element while it is locked. */
function useAsBusyFocus(root: RefObject<HTMLElement | null>, busy: boolean): void;

/** For a button that brings in fields, such as "Add address". */
function useAsFocusFirstAfter<E extends HTMLElement = HTMLElement>(): UseAsFocusFirstAfterReturn<E>;

interface UseAsFocusFirstAfterReturn<E extends HTMLElement> {
  /** For the element whose fields get the focus. */
  rootRef: RefObject<E | null>;
  /** Runs `action`, then focuses the first input. `renders`: when it is there. Default `1`. */
  runAndFocus: (action: () => void, renders?: number) => void;
  /** The same for the first input that was not there before. */
  runAndFocusNew: (action: () => void, renders?: number) => void;
}

/** The same with an action that opens the section at `path` too. */
function useAsOptionalAddFlow(options: UseAsOptionalAddFlowOptions): UseAsOptionalAddFlowReturn;

interface UseAsOptionalAddFlowOptions {
  path: string;
}

interface UseAsOptionalAddFlowReturn {
  /** For `runAndFocus()`. */
  openingSection: (action: () => void) => () => void;
}

/** Runs an action, then focuses the first input in `scope` that was not there before. */
function focusNewFocusableAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** Removes a row. The focus goes to the remove button of the next row, else of the one before, else to "Add". */
function removeRowKeepingFocus(
  remove: () => void,
  index: number,
  targets: RowFocusTargets,
): Promise<void>;

interface RowFocusTargets {
  rows: () => readonly (Element | undefined)[];
  removeButton: (row: Element) => HTMLElement | null | undefined;
  addButton: () => HTMLElement | null | undefined;
}

/** Empties a field. The focus goes to `button`, or stays at the field. */
function clearKeepingFocus(
  clear: () => void,
  field: HTMLElement | null | undefined,
  button?: () => HTMLElement | null | undefined,
): Promise<void>;

/** For a button beside an input that goes when it is pressed, such as the × of a chip. */
function pressKeepingFocus(
  press: () => void,
  input: () => HTMLElement | null | undefined,
  chip?: { index: number; buttons: () => ArrayLike<HTMLElement> | undefined },
): Promise<void>;

/** For `onFocus` of an input that is replaced more often than edited: selects its text. */
function selectOnFocus(event: { readonly target: EventTarget | null }): void;

/** A focus that opens no list, and whether the focus event of now is one. */
function focusQuietly(element: HTMLElement | null | undefined): void;
function isQuietFocus(): boolean;

/** For `keydown` of a button that adds or removes: a held Enter presses it once. */
function ignoreHeldEnter(event: globalThis.KeyboardEvent): void;

/** What stands where an element stood, after a render has replaced it. */
function replacementOf(element: Element | null | undefined): () => HTMLElement | null;
```

- **`focusFirstField()`** waits for a picker that is loading. It passes over one that holds a value, unless there is no other field. In a form that is only read it takes the first button. It moves the focus only when the dialog itself or nothing has it.
- **`rememberFocus()`** gives the focus to `opener`, else to what had it. Safari gives a clicked button no focus, so pass the button there. For an entry of a menu that is gone, the button of the menu gets it.

Guides: [A dialog of your own](/forms/own-ui#a-dialog-of-your-own), [Your Own Array, Union or Tuple](/forms/own-structures).
