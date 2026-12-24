---
outline: deep
framework: react
counterpart: /api/vue-form
---

# @atscript/react-form

Forms from annotated `.as` types, for React 19: the components, and the hooks they are made of. The guide is [Forms](/forms/); this page has the signatures.

```bash
pnpm add @atscript/react-form @atscript/ui @atscript/ui-styles @atscript/db-client @atscript/typescript
```

Everything is exported from the package itself. Each component has a file of its own too, with the same name: `import { AsInput } from "@atscript/react-form/as-input"`. The return type of a hook has the hook's name with `Return` (`UseAsPickerReturn`). The subpath `/locale` has the part without components ([Language and texts](#language-and-texts)). `/internal` is for our own packages: any release may change it. The React packages are released together and need the same version of each other: update them together.

The components can be rendered on a server. They are client components: a file of a React Server Components app that uses them has `"use client"` ([Next.js](/guide/nextjs)).

## Components

### `AsForm`

```typescript
function AsForm(props: AsFormProps): ReactElement;

type AsFormProps = {
  types: AsTypeComponents;
  components?: AsFieldComponents;
  hideRootTitle?: boolean;
  hideSubmit?: boolean;
  renderHeader?: (state) => ReactNode;
  renderBefore?: (state) => ReactNode;
  renderAfter?: (state) => ReactNode;
  renderError?: (state & { message: string | undefined; dismiss: () => void }) => ReactNode;
  renderSubmit?: (state & { text: string }) => ReactNode;
  renderFooter?: (state) => ReactNode;
  renderLoading?: (state) => ReactNode;
} & FormAttributes &
  (UseAsFormOptions | { form: AsFormHandle });
```

A form with all its fields. Give it either the options of [`useAsForm`](#useasform-options), or a `form` that you made with it. The other attributes (`id`, `className`, `data-…`) go to the `<form>` element. Its `method` is `post` unless you pass another one. The form submits through `onSubmit`; `method` and `action` (an address, no function) count only on a page rendered by a server, until its script runs: a GET would write what was typed, a password too, into the address. What was [filled in until then](/guide/nextjs#the-form) becomes the form's.

`state` (`AsFormRenderState`) is what [`useAsFormState`](#useasformstate-select-form) returns, with `submit`, `action`, `reset`, `revert` and the `form`. See [Around the fields](/forms/customization#around-the-fields).

### `AsFormRoot`

```typescript
interface AsFormRootProps {
  form: AsFormHandle;
  /** For `<AsField>` inside. A form without one needs none. */
  types?: AsTypeComponents;
  components?: AsFieldComponents;
  hideRootTitle?: boolean;
  children?: ReactNode | ((state: AsFormState) => ReactNode);
}
```

A form without markup, for [your own UI](/forms/own-ui-react). It runs the form while it is on the page.

### `AsField`

```typescript
interface AsFieldProps {
  field: FormFieldDef;
  /** An error of your own, below the form's `errors`. */
  error?: string;
  /** For a row of an array. */
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
  followValue?: boolean | "component";
}
```

One field, with the component the maps have for it. `fieldOf(def, "name")` finds the field.

### `AsIterator`

```typescript
interface AsIteratorProps {
  /** The form's definition, or `objectDef` of an object field. */
  def: FormDef;
  /** Some of its fields only. */
  fields?: readonly FormFieldDef[];
  /** Where these fields are below the component, when their own paths do not say it. */
  pathPrefix?: string;
  /** How many section levels your markup stands for. */
  levels?: number;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
}
```

The fields of a definition, one `<AsField>` each. See [Components that hold other fields](/forms/custom-components-react#components-that-hold-other-fields).

### `AsFieldScope`

```typescript
interface AsFieldScopeProps {
  /** `position` of `useAsField`, of the field whose fields are inside. Default: the one around. */
  position?: AsFieldPosition;
  pathPrefix?: string;
  levels?: number;
  children?: ReactNode;
}
```

Puts the fields inside it below a field. `<AsField>` does it for its component; you need it around the inner fields of an object, an array, a tuple or a union that you render with `useAsField`.

### `AsCollapsible`

```typescript
interface AsCollapsibleProps {
  title?: string;
  description?: string;
  /** Odd: a section; even: a card. 0, for a form that is an array itself: a card that starts open. */
  level: number;
  path: string;
  defaultOpen?: boolean;
  optional?: boolean;
  optionalEnabled?: boolean;
  onAdd?: () => void;
  locked?: boolean;
  error?: string;
  errorId?: string;
  hidden?: boolean;
  arrayIndex?: number;
  isDirty?: boolean;
  className?: string;
  ref?: Ref<HTMLDetailsElement>;
  titleExtras?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  empty?: ReactNode;
  children?: ReactNode;
}
```

A section that opens and closes. The props in detail: [Collapsible Sections](/forms/collapsible-sections).

### `AsPickerPopup`

```typescript
interface AsPickerPopupProps {
  open: boolean;
  onClose: () => void;
  /** The input and what belongs to it. */
  anchor: ReactElement;
  anchorRef: RefObject<HTMLElement | null>;
  inputRef: RefObject<HTMLElement | null>;
  className?: string;
  /** The element to put the popup into. Default: in place, below the input. */
  container?: HTMLElement | null;
  children: ReactNode;
}
```

The popup below the input of a picker. Escape, a press outside and Tab out of it close it, and nothing around it.

### The fields {#fields}

`AsInput`, `AsNumber`, `AsDecimal`, `AsSelect`, `AsMultiSelect`, `AsRadio`, `AsCheckbox`, `AsDate`, `AsDatetime`, `AsTime`, `AsParagraph`, `AsAction`, `AsRef`, `AsObject`, `AsArray`, `AsUnion`, `AsTuple`: one for each [field type](/forms/field-types). They take [`AsComponentProps`](#ascomponentprops-v). Three have props of their own:

```typescript
interface AsRefProps extends AsComponentProps {
  renderTrailing?: (picker: AsRefRenderState) => ReactNode;
  renderListEnd?: (picker: AsRefRenderState) => ReactNode;
  popupContainer?: HTMLElement | null;
}

interface AsRefRenderState {
  searchText: string;
  selectItem: (row: Record<string, unknown>) => void;
  scope: ValueHelpScope;
  clientFactory?: ClientFactory;
  close: () => void;
  focus: () => void;
}

interface AsMultiSelectProps extends AsComponentProps {
  popupContainer?: HTMLElement | null;
}

interface AsActionProps extends AsComponentProps {
  text?: string;
  align?: "left" | "center" | "right";
}
```

See [A picker of your own next to the list](/forms/references#a-picker-of-your-own-next-to-the-list) and [Alt-action text and alignment](/forms/actions#alt-action-text-and-alignment).

### `AsFieldShell`

```typescript
interface AsFieldShellProps extends Omit<AsComponentProps, "value" | "onChange" | "displayText"> {
  children?: ReactNode;
  fieldClass?: string;
  chromeless?: boolean;
  hideEmptyPlaceholder?: boolean;
  hideOptionalClear?: boolean;
  hideVariantPicker?: boolean;
  renderHeader?: (state: AsFieldShellState) => ReactNode;
  renderStatus?: (state: AsFieldShellState) => ReactNode;
  afterInput?: ReactNode;
}

interface AsFieldShellState {
  isDirty: boolean;
  statusId: string;
  error: string | undefined;
  hint: string | undefined;
}
```

What the fields stand in: `<AsFieldShell {...props}>your control</AsFieldShell>`. `data-…` and `aria-…` attributes go to its root element. See [Wrap with `AsFieldShell`](/forms/customization#level-3-—-wrap-with-asfieldshell).

### `createDefaultTypes()`

```typescript
function createDefaultTypes(): AsTypeComponents;
```

A new map with our component for every field type. Make one, outside of your components.

## The form

### `useAsFormDef(type, options?)` {#useasformdef-type-options}

```typescript
function useAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  options?: UseAsFormDefOptions,
): AsFormDefOf<T>;

interface UseAsFormDefOptions<TFormData> extends CreateFormDefOptions {
  /** The data to edit. The form gets a copy; other data that comes later replaces it. */
  data?: TFormData;
  /** What `@ui.form.fn.value` reads as its context while the defaults are made. */
  context?: Record<string, unknown>;
  /** What the data belongs to: with the same key, a type that is read again keeps it. */
  dataKey?: string | number;
  // of CreateFormDefOptions:
  mode?: "create" | "edit";
  versionColumn?: string | false;
  metaFields?: Record<string, { readOnly?: boolean }>;
}
```

The definition of a form and its data, `{ def, formData }`, made once for the component. `data` is compared by its content. Another `mode`, `metaFields` or `versionColumn` makes the definition again and keeps the data, so `mode: row ? "edit" : "create"` works for a record that comes later. `dataKey` is for a type that is read again, such as in
[another language](/guide/i18n#types-compiled-into-the-client); name the source and the record in it. See [What stays the same](/guide/react-renders) and, for `mode`, [Emptied inputs](/forms/validation#emptied-inputs).

`createAsFormDef(type, context?, options?)` does the same outside of a component, each time it is called.

### `useAsForm(options)` {#useasform-options}

```typescript
function useAsForm(options: UseAsFormOptions): AsFormHandle;

interface UseAsFormOptions<TFormData, TFormContext> {
  def: FormDef;
  /** The one of `useAsFormDef`: the same object at every render. Left out: the form starts empty. */
  formData?: { value: TFormData };
  /** For the form's rules and functions: `context` in `@ui.form.fn.*`. */
  formContext?: TFormContext;
  /** Default `"on-change"`. */
  firstValidation?: "on-change" | "touched-on-blur" | "on-blur" | "on-submit" | "none";
  /** By path; `__form` for the form's own. A new object shows them again. */
  errors?: Record<string, string | undefined>;
  /** Read once. */
  clientFactory?: ClientFactory;
  defaultOpenSections?: boolean;
  /** `createAsNestedSectionsStore()`, for a page with its own "Expand all". Read once. */
  sections?: AsNestedSectionsStore;
  /** Read when a field mounts. */
  optionalMode?: "business" | "technical";
  loading?: boolean;
  /** Read once. */
  trackChanges?: boolean;
  onSubmit?: (data) => void;
  onError?: (errors: TAsFormError[]) => void;
  onAction?: (name: string, data) => void;
  onUnsupportedAction?: (name: string, data) => void;
  onChange?: (type: TAsChangeType, path: string, value: unknown, data) => void;
}

type TAsFormError = { path: string; message: string };
type TAsChangeType = "update" | "array-add" | "array-remove" | "union-switch";
```

Makes a form and returns its handle, the same object at every render. Hand it to one `<AsForm form={form}>` or `<AsFormRoot form={form}>`. `data` in the callbacks is the data itself, without the container `{ value }` (`TAsFormValue`). The callbacks are always those of the last render.

`onChange` hears of a change when the user has finished it: left an edited input, added or removed a row, switched a variant.

### `AsFormHandle`

```typescript
interface AsFormHandle<TFormData, TFormContext> {
  submit(): TAsFormSubmitResult;
  action(name: string): void;
  reset(): Promise<void>;
  revert(): Promise<void>;
  setErrors(errors: Record<string, string>): void;
  clearErrors(): void;
  dismissError(path: string): void;
  dismissFormError(): void;
  getPatch<TPatch = Record<string, unknown>>(options?: FormDiffOptions): TPatch;
  getChanges(): FormFieldChange[];
  isDirtyPath(path: string): boolean;
  /** `sent`: `getState().data` from when the save began. */
  rebase(sent?: TFormData): void;
  rebaseOnto(row: TFormData, options?: FormRebaseOptions): RebaseOntoResult;
  getState(): AsFormState;
  /** `<form {...form.formProps}>` */
  formProps: AsFormElementProps;
}

type TAsFormSubmitResult = { ok: true; data } | { ok: false; errors: TAsFormError[] };
interface RebaseOntoResult {
  conflicts: string[];
  reapplied: FormFieldChange[];
}
```

| Function                                                        | What it does                                                                                               |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `submit`                                                        | Validates and submits: `onSubmit` or `onError`, and [the outcome](/forms/validation#the-outcome-of-submit) |
| `action`                                                        | Runs a form action, as its button does                                                                     |
| `reset`                                                         | [The values of a new form](/forms/validation#what-reset-does)                                              |
| `revert`                                                        | [Back to the loaded data](/forms/change-tracking#discard-changes-revert); needs `trackChanges`             |
| `setErrors`, `clearErrors`, `dismissError`, `dismissFormError`  | [Errors](/forms/validation#external-errors)                                                                |
| `getPatch`, `getChanges`, `isDirtyPath`, `rebase`, `rebaseOnto` | [Change tracking](/forms/change-tracking); without `trackChanges` they say "nothing changed"               |
| `getState`                                                      | What the form shows now, for an event handler                                                              |

`rebase(sent)` after a save makes what was sent the baseline: what the user typed since stays an edit
([After a successful save](/forms/change-tracking#after-a-successful-save-rebase)). Without an argument, or as an
event handler (`onClick={form.rebase}`), the current data becomes the baseline. An argument that is no data of
this form (`undefined` too) does the same, and is reported in development.

They are for events and effects. While rendering, read the form with `useAsFormState`.

### `useAsFormState(select?, form?)` {#useasformstate-select-form}

```typescript
function useAsFormState(select?: undefined, form?: AsFormHandle): AsFormState;
function useAsFormState<R>(select: (state: AsFormState) => R, form?: AsFormHandle): R;

interface AsFormState<TFormData, TFormContext> {
  def: FormDef;
  /** Another number after each reset, and for another form: a `key` for what has to start over. */
  mountKey: number;
  title: string | undefined;
  description: string | undefined;
  /** A copy of the data. */
  data: TFormData;
  errors: Record<string, string | undefined> | undefined;
  formError: string | undefined;
  /** [Errors no field shows](/forms/validation#where-an-error-shows): `{ path, label, message }[]`. */
  hiddenErrors: readonly TAsHiddenError[];
  /** Whether the submit button is disabled. */
  submitDisabled: boolean;
  loading: boolean;
  submitText: string;
  formContext: TFormContext | undefined;
  isDirty: boolean;
  changes: readonly FormFieldChange[];
  isDirtyPath: (path: string) => boolean;
  getPatch: <TPatch = Record<string, unknown>>(options?: FormDiffOptions) => TPatch;
  optionalMode: TOptionalMode | undefined;
  /** Whether the form edits a stored record. */
  edit: boolean;
}

type TAsHiddenError = { path: string; label: string; message: string };
```

What a form shows. With `select`, the component renders again only when the selected value changes. `form` is a handle; without it, the form around the component.

### `useAsFormContext()`

```typescript
function useAsFormContext(): AsFormHandle;
```

The handle of the form around the component.

## A field

### `useAsField(field, options?)` {#useasfield-field-options}

```typescript
function useAsField<V>(field: FormFieldDef<V>, options?: UseAsFieldOptions): UseAsFieldReturn<V>;

interface UseAsFieldOptions {
  error?: string;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
  /** For a field that holds others: whether to have its `value`. Default `false`. */
  followValue?: boolean | "component";
}

interface UseAsFieldReturn<V> extends AsComponentProps<V> {
  /** The component the maps have for the field. */
  component: AsFieldComponent | undefined;
  /** For `<AsFieldScope position>` around the fields inside. */
  position: AsFieldPosition;
}
```

`<AsField>` as a hook: everything its component would get. The field is part of the form while the component is on the page. See [Hooks only](/forms/own-ui-react#hooks-only).

### `useAsCustomField(options)` {#useascustomfield-options}

```typescript
function useAsCustomField<V>(options: UseAsCustomFieldOptions<V>): UseAsCustomFieldReturn;

interface UseAsCustomFieldOptions<V> {
  /** Where its errors belong. */
  path: string;
  value: V;
  onChange: (value: V) => void;
  rules?: TFormRule<V>[];
  /** What a reset writes. Only for a value outside of the form's data. */
  resetValue?: V;
}
type TFormRule<V> = (value: V, data?, context?) => boolean | string;

interface UseAsCustomFieldReturn {
  error: string | undefined;
  onBlur: () => void;
  isDirty: boolean;
}
```

A value with rules of your own that takes part in the form's validation: [A control outside of the type](/forms/custom-components-react#useascustomfield).

### `fieldOf(def, path)`

```typescript
function fieldOf<TData, P>(def: FormDef<TData>, path: P): FormFieldDef;
```

A field by its name, with the type of its value (`FieldPathOf`, `FieldValueAt`). It is the one of [`@atscript/ui`](/api/ui#fieldof-def-path).

### `useAsFieldShell(props)` {#useasfieldshell-props}

```typescript
function useAsFieldShell(props: UseAsFieldShellOptions): UseAsFieldShellReturn;

interface UseAsFieldShellReturn {
  /** The label, and the `#2` of a row. */
  labelParts: { base: string; suffix?: string } | undefined;
  /** Not disabled and not read-only. */
  editable: boolean;
  /** The control shows; else "Not set" in its place. */
  showEditor: boolean;
  showPlaceholder: boolean;
  showOptionalClear: boolean;
  showRemove: boolean;
  /** Whether to mark the field as changed. */
  isDirty: boolean;
  hint: string | undefined;
  statusId: string;
  placeholderDescribedBy: string | undefined;
  /** For the element around the control: whether the focus is in it counts. */
  inputRowProps: { onFocus; onBlur };
}
```

`<AsFieldShell>` without its markup. It takes the props of a field component.

## Fields that hold others

Each takes the field and works inside the component that `<AsField>` renders for it. Where you called `useAsField` yourself, pass the `position` it returned.

### `useAsArray(field, options?)` {#useasarray-field-options}

```typescript
interface UseAsArrayOptions {
  position?: AsFieldPosition;
  /** The label of a row without one of its own. */
  itemName?: string;
  /** Default: what the form and the field say. */
  locked?: boolean;
}
interface UseAsArrayReturn {
  rows: AsArrayRow[];
  /** The kinds of rows, when the items are a union. */
  variants: FormUnionVariant[];
  isOptional: boolean;
  isEmpty: boolean;
  canAdd: boolean;
  canRemove: boolean;
  /** `@ui.array.add.label`: the text of your add button. */
  addLabel: string | undefined;
  /** `@ui.array.remove.label`: the name of a row's remove button. */
  removeLabel: string | undefined;
  addItem: (variant?: number) => void;
  removeItem: (index: number) => void;
  clear: () => void;
}
interface AsArrayRow {
  /** Its React key: it stays with the row. */
  key: string;
  index: number;
  field: FormFieldDef;
  remove: () => void;
}
```

### `useAsTuple(field, options?)` {#useastuple-field-options}

```typescript
interface UseAsTupleReturn {
  positions: { field: FormFieldDef; arrayIndex: number | undefined }[];
  isOptional: boolean;
  isEmpty: boolean;
  clear: () => void;
  /** A required tuple does it by itself. */
  fillMissing: () => void;
}
```

### `useAsUnion(field, options?)` {#useasunion-field-options}

```typescript
interface UseAsUnionReturn {
  variants: FormUnionVariant[];
  currentIndex: number;
  changeVariant: (index: number) => void;
  /** The field of the current variant. */
  innerField: FormFieldDef | undefined;
  isSet: boolean;
  /** Focus is in an input of the variant: keep it on the page. */
  editing: boolean;
  /** For `<AsFieldScope>` around the fields of the variant. */
  position: AsFieldPosition;
}
```

`variantLabel(variant, t, modelT)` writes the label of a variant. `useAsUnionVariant()` is for the component of a variant: the variants and the switch of the union around it, or `undefined`.

### `useAsOptionalField(field)` {#useasoptionalfield-field}

```typescript
function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn;

interface UseAsOptionalFieldReturn {
  optional: boolean;
  enabled: boolean;
  toggle: (enabled: boolean) => void;
}
```

Switches an optional field next to the component on, with its default value, and off.

## The place in the form

| Hook                           | Returns                                                                    |
| ------------------------------ | -------------------------------------------------------------------------- |
| `useAsPath()`                  | Where the component is in the data: `"items.2"`; `""` at the root          |
| `useAsLevel()`                 | How deep: 0 for the form's own object, -1 outside                          |
| `useAsValueAt<T>(path)`        | `[value, setValue]` of any path                                            |
| `useAsSibling<T>(name)`        | `[value, setValue]` of the field next to the component's                   |
| `useAsVisibleFields(fields)`   | The ones that are not hidden                                               |
| `useAsDescendantErrorCounts()` | `ReadonlyMap<string, number>`: the errors at each path and below it        |
| `useAsErrorDismiss()`          | `(path) => void`: hides an error of `errors`, as an edit of the field does |
| `useAsTypeMap()`               | `{ types, components }` of the form                                        |

### `useAsFieldScope()`

```typescript
interface UseAsFieldScopeReturn {
  absolutePath: (field: FormFieldDef) => string;
  resolveProp: <T>(
    field: FormFieldDef,
    fnKey?: string,
    staticKey?: string,
    options?: TResolveFieldPropOptions<T>,
  ) => T | undefined;
  scopeFor: (field: FormFieldDef, options?: { withEntry?: boolean }) => TFnScope;
  displayText: (field: FormFieldDef, value: unknown) => string;
}
```

About a field that you do not render. The functions read the form as it is now: call them in [`useTracked`](#following-the-state) to follow it.

## Sections

### `useAsSection(options)` {#useassection-options}

```typescript
function useAsSection(options: UseAsSectionOptions): UseAsSectionReturn;

interface UseAsSectionOptions {
  path: string;
  level: number;
  defaultOpen?: boolean;
}
interface UseAsSectionReturn {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  errorCount: number;
}
```

`<AsCollapsible>` without its markup.

### `useAsNestedSections(store?)` {#useasnestedsections-store}

```typescript
function useAsNestedSections(store?: AsNestedSectionsStore): UseAsNestedSectionsReturn;

interface UseAsNestedSectionsReturn {
  open: ReadonlySet<string>;
  isOpen: (path: string) => boolean;
  allOpen: boolean;
  setOpen: (path: string, open: boolean) => void;
  toggle: (path: string) => void;
  expandAll: () => void;
  collapseAll: () => void;
}
function createAsNestedSectionsStore(options?: {
  /** Sections start open, also those that appear later. A function is asked for each. */
  defaultOpen?: boolean | (() => boolean | undefined);
}): AsNestedSectionsStore;
```

The open sections of the form around the component, or of a store of the page: [Expand all, from the page](/forms/nested-objects#expand-all-from-the-page).

## Inputs

### `useAsTextInput(value, onText, options?)` {#useastextinput}

```typescript
function useAsTextInput(
  value: string | number | null | undefined,
  onText: (text: string, event: Event) => void,
  options?: { type?: string; autocomplete?: string },
): UseAsTextInputReturn; // { inputProps: AsTextInputProps }
```

`<input {...useAsTextInput(value, onChange, props).inputProps} />`, with the `props` of the field. While an input method composes a word, the text stays in the input.

React writes the `value` of an input into the HTML of the page as well. With the props of the field as `options`, a password
(`type` is `password`) or a one-time code (`autocomplete` has `one-time-code`, `current-password` or `new-password`)
stays out of it: `inputProps` then has no `value`, and its `ref` writes the text. `<AsInput>` does so. For a `ref` of your own, call both.

### `useAsNumberInput(options)`

```typescript
function useAsNumberInput(options: UseAsNumberInputOptions): UseAsNumberInputReturn; // { inputProps: AsNumberInputProps }

interface UseAsNumberInputOptions<V> {
  value: V | undefined;
  onChange(value: V | undefined): void;
  /** Whether it stores a number, or the text of a decimal. */
  field?: FormFieldDef;
  emptiedValue?: unknown;
  prefix?: string;
  suffix?: string;
  readonly?: boolean;
  onBlur?: () => void;
}
```

A number in one `<input type="text">`, as the user's language writes it. The props of a field component have all the options: `useAsNumberInput(props)`.

It writes a number, and for a `field` that stores a decimal the text the field keeps (`"12.50"`). A value that is a text does
not compile without `field`; for a decimal of your own state take `useAsDecimalInput`.

### `useAsDecimalInput(options)`

```typescript
function useAsDecimalInput(options: UseAsDecimalOptions): UseAsDecimalInputReturn;

interface UseAsDecimalInputReturn {
  inputProps: AsNumberInputProps;
  /** How many decimals the input takes. */
  scale: number;
}
```

A decimal in one input: `<input {...useAsDecimalInput(props).inputProps} inputMode="decimal" />`. The options are those of
[`useAsDecimal`](#useasdecimal-options).

- No digit is lost: a value kept as a text stays one, and an empty one becomes one.
- The text stays as typed (`12.` on the way to `12.5`) until the focus leaves; then it is written as the language does, `1,234.50`.
- Digits past `scale` are left out. The arrow keys step the value by 1.

### `useAsDecimal(options)`

```typescript
function useAsDecimal(options: UseAsDecimalOptions): UseAsDecimalReturn;

interface UseAsDecimalOptions<V> extends UseAsNumberInputOptions<V> {
  scale?: number;
  precisionScale?: number;
}
interface UseAsDecimalReturn {
  integerProps: AsNumberInputProps & AsDecimalPartProps;
  decimalProps: AsNumberInputProps & AsDecimalPartProps;
  scale: number;
  decimalSeparator: string;
  isNegative: boolean;
  /** As the language writes it: `1,234.50`. */
  text: string;
}
```

A decimal in two inputs, before and after the separator, that behave like one. No digit is lost.

### `useAsDate(options)`

```typescript
function useAsDate(options: UseAsDateOptions): UseAsDateReturn; // { inputProps: AsDateInputProps }

interface UseAsDateOptions<V> {
  value: V | undefined;
  onChange(value: V | undefined): void;
  kind: "date" | "datetime" | "time";
  emptiedValue?: unknown;
  /** Whether it stores a text or a timestamp. */
  field?: FormFieldDef;
}
```

`<input {...useAsDate({ ...props, kind: "date" }).inputProps} />`, for each way a type stores a date.

### `useAsTriStateCheckbox({ value, onChange })`

Returns `inputProps` for an `<input type="checkbox">` and `indeterminate`: a missing value shows as neither checked nor unchecked.

## Pickers

### `useAsPicker(options)`

```typescript
function useAsPicker<T>(options: UseAsPickerOptions<T>): UseAsPickerReturn<T>;

interface UseAsPickerOptions<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  isSelected: (item: T) => boolean;
  onPick: (item: T) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Several can be picked: the list stays open. */
  multiple?: boolean;
  /** The options are not those of the typed text yet: Enter picks none. */
  pending?: boolean;
  /** Enter picked nothing: no option is marked, or they are `pending`. */
  onEnter?: () => void;
}
interface UseAsPickerReturn<T> {
  inputProps: { … };
  listProps: { … };
  getOptionProps: (item: T, index: number) => AsPickerOptionProps;
  /** Marks the first option again, when the search has changed. */
  markFirst: () => void;
  /** Marks the selected option, or none, as an opened list does: for a button that clears the value. */
  markSelected: () => void;
}
```

The keyboard and the ARIA of an input with a list below it. Filtering the options, placing the list and closing it on a press outside are yours, or those of [`<AsPickerPopup>`](#aspickerpopup). An option has `data-highlighted` while it is the one Enter picks, and `data-state="checked"` when it is selected. While the list is open, Enter never submits the form.

A list that opens marks the selected option. When there is none it marks no option, or the first with `multiple`. So in a list of one value Enter changes nothing until the user has typed (`markFirst`) or moved the mark: it closes the list, or calls `onEnter` when nothing is marked.

When the options come from a search, say with `pending` that they are still those of an earlier text, or Enter picks the first of them. `onEnter` is then the place to search at once:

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

### `useAsTags(options)`

```typescript
function useAsTags(options: UseAsTagsOptions): UseAsTagsReturn;

interface UseAsTagsOptions {
  value: (string | number)[] | undefined;
  onChange(value: (string | number)[] | undefined): void;
  field?: FormFieldDef;
  onBlur?: () => void;
}
interface UseAsTagsReturn {
  tags: readonly (string | number)[];
  /** The one Backspace removes. */
  marked: number | undefined;
  remove: (index: number) => void;
  inputProps: { … };
}
```

[Free-entry arrays](/forms/field-types#free-entry-arrays-tags): Enter or a comma adds the typed text.

### `useAsRefPicker(props)`

```typescript
function useAsRefPicker(props: UseAsRefPickerOptions): UseAsRefPickerReturn;

interface UseAsRefPickerReturn {
  /** `"none"`: no dictionary, or it cannot be read. Show a text input. */
  status: "loading" | "ready" | "none";
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  rows: readonly AsRefPickerRow[];
  searching: boolean;
  /** `rows` are not those of the typed text yet: a search is due, runs or failed. */
  pending: boolean;
  /** Searches at once, when `pending` and no search runs. */
  searchNow: () => void;
  selectedKey: string | undefined;
  inputText: string;
  type: (text: string) => void;
  searchText: string;
  scope: ValueHelpScope;
  clientFactory: ClientFactory | undefined;
  onFocus: () => void;
  onBlur: () => void;
  /** Writes the row's value and the fields the binding fills from it. */
  selectItem: (row: Record<string, unknown>) => void;
  canClear: boolean;
  clear: () => void;
}
interface AsRefPickerRow {
  key: string;
  code: string;
  label: string | undefined;
  description: string | undefined;
  row: Record<string, unknown>;
}
```

The state of [`AsRef`](/forms/references): its list, its search and the text of its input. It takes the props of the field component.

### `useAsValueHelp(options)`

```typescript
function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn;

interface UseAsValueHelpOptions {
  value: unknown;
  onChange(value: unknown): void;
  /** `valueHelp` of the props. */
  info: ValueHelpInfo;
  onBlur?: () => void;
  open?: boolean;
  /** Rows per search. Default 20. */
  limit?: number;
  readonly?: boolean;
}
interface UseAsValueHelpReturn {
  status: UseAsValueHelpStatus;
  resolved: ResolvedValueHelp | null;
  searchText: string;
  search: (text: string) => void;
  results: readonly Record<string, unknown>[];
  searching: boolean;
  /** `results` are not those of `searchText` yet: a search is due, runs or failed. */
  pending: boolean;
  /** Searches at once, when `pending` and no search runs. */
  searchNow: () => void;
  scope: ValueHelpScope;
  selectItem: (row: Record<string, unknown>) => void;
  commitValue: (value: unknown) => void;
  clear: () => void;
}
```

The dictionary alone, for a picker that is no list below an input.

### Helpers for controls

| Function                                   | For                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `useAsControlUse(onLeave)`                 | An input with a list or chips: calls `onLeave` once both are left          |
| `useAsGroupUse(onLeave)`                   | Several inputs of one value: `<div {...useAsGroupUse(onBlur).groupProps}>` |
| `useAsOutsidePress(open, isInside, close)` | Closes a list on a press outside, and ends the press there                 |
| `isComposing(event)`                       | Whether a key belongs to an input method                                   |

## Focus

| Function                                        | What it does                                                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsBusyFocus(ref, busy)`                     | Keeps the focus in an element across a phase in which it is locked                                                                                                                                                                                                              |
| `useAsFocusFirstAfter()`                        | `{ rootRef, runAndFocus, runAndFocusNew }`: for a button that brings in fields                                                                                                                                                                                                  |
| `useAsOptionalAddFlow({ path })`                | `{ openingSection }`: an "Add …" action that opens the section too                                                                                                                                                                                                              |
| `useAsDropdown({ locked }?)`                    | `{ ref, isOpen, toggle, close, select }`: a menu below a button                                                                                                                                                                                                                 |
| `focusFirstField(dialog)`                       | For a dialog of your own that has opened: focuses the first field the user can edit, without opening its list, else the submit button. Waits for a picker that is loading. The dialog, or nothing, has to have the focus: focus that is on something in it, or elsewhere, stays |
| `rememberFocus(opener?)`                        | For a dialog of your own that opens: returns the function that gives the focus back, to `opener`, else to what had it                                                                                                                                                           |
| `removeRowKeepingFocus(remove, index, targets)` | Removes a row; the focus goes to the button of the next one                                                                                                                                                                                                                     |
| `clearKeepingFocus(clear, element, button?)`    | Empties a field; the focus stays at it                                                                                                                                                                                                                                          |
| `focusNewFocusableAfter(action, …)`             | Runs an action, then focuses the first input that was not there before                                                                                                                                                                                                          |
| `pressKeepingFocus(press, input, chip?)`        | For a button beside an input that goes away when it is pressed, such as the × of a chip: the focus goes to the × of the next chip, else to the input                                                                                                                            |
| `selectOnFocus(event)`                          | For `onFocus` of an input whose value is replaced more often than edited, such as a number: selects the whole text, and the first click into the input leaves it selected. After a key, a drag over a part or that click, a click places the cursor                             |
| `focusQuietly(element)`, `isQuietFocus()`       | A focus that opens no list                                                                                                                                                                                                                                                      |
| `ignoreHeldEnter(event)`                        | For `keydown` of a button that adds or removes: a held Enter presses it once                                                                                                                                                                                                    |
| `replacementOf(element)`                        | What stands where an element stood, after a render has replaced it                                                                                                                                                                                                              |

How the two for dialogs go together: [A dialog of your own](/forms/own-ui-react#a-dialog-of-your-own).

## Language and texts

### `AsLocaleProvider`

```typescript
interface AsLocaleProviderProps {
  /** BCP 47. Left out: the runtime's. */
  locale?: string;
  /** Asked first. Keep the same function while its texts are the same. */
  translate?: (id: string, params?, locale?: string) => string | undefined;
  /** In the browser: the texts the server render used. */
  served?: AsServedTexts;
  /** On a server: any object made for this one render. */
  ssrContext?: object;
  children?: ReactNode;
}
function getAsServedTexts(ssrContext: object): AsServedTexts | undefined;
```

One, around the app. See [Language & Translations](/guide/i18n).

### `useAsLocale()`

```typescript
function useAsLocale(): UseAsLocaleReturn; // { locale: string | undefined; t: UiT }
```

The app's locale, and `t("UI_CANCEL")` for its texts.

### `useAsModelTexts()` {#useasmodeltexts}

```typescript
function useAsModelTexts(): UserTextT | undefined;
```

Translates the model's own texts (labels, hints, option labels): the last argument of `fieldText` and `variantLabel`. `undefined` when the server has done it.

### `useValueHelpTexts(clientFactory?)` {#usevaluehelptexts}

Returns `text(field, code)`, a code with its dictionary text, for a view that is no form: `useTracked(() => texts.text(field, code))`.

## Following the state

```typescript
function useTracked<T>(read: () => T): T;
```

The value of a function that reads the state of a form, such as `displayText` or the ones of `useAsFieldScope()`. The component renders again when it changes.

The subpath `/reactivity` ties a component to the state the packages themselves are built on (`useTracked` for a ref too, `useUnit`, `useLive`, `useAsUnitTexts`, `plainOf`). An app needs none of it, and the types of Vue show there.

## Types

### `AsComponentProps<V>` {#ascomponentprops-v}

```typescript
interface AsComponentProps<V> {
  // The value
  value: V | undefined;
  onChange(value: V | undefined): void;
  onBlur: () => void;
  isSet: boolean;
  emptiedValue?: unknown;
  displayText: () => string;
  // Texts
  label?: string;
  description?: string;
  hint?: string;
  placeholder?: string;
  title?: string;
  singularLabel?: string;
  // State
  error?: string;
  disabled?: boolean;
  hidden?: boolean;
  readonly?: boolean;
  required?: boolean;
  isDirty: boolean;
  // Optional fields
  optional?: boolean;
  optionalMode?: TOptionalMode;
  onToggleOptional?: (enabled: boolean) => void;
  // The field
  field: FormFieldDef;
  type: string;
  name: string;
  path: string;
  level?: number;
  options?: TFormEntryOptions[];
  valueHelp?: ValueHelpInfo;
  maxLength?: number;
  autocomplete?: string;
  formAction?: TFormAction;
  onAction: (name: string) => void;
  // A row of an array
  arrayIndex?: number;
  onRemove?: () => void;
  canRemove?: boolean;
  /** The name of the remove button: `@ui.array.remove.label`. */
  removeLabel?: string;
  // Before and after the input
  prefix?: string;
  suffix?: string;
  prefixIcon?: string;
  suffixIcon?: string;
  hasAdornment: boolean;
  currencyCode?: string;
  unitCode?: string;
  precisionScale?: number;
  scale?: number;
  // For the elements
  className: string;
  style?: CSSProperties;
  inputId: string;
  errorId: string;
  descId: string;
  statusId?: string;
  ariaDescribedBy?: string;
}
```

What a field component gets. The ones to know first are explained in [Custom Field Components](/forms/custom-components-react#the-props).

### Component maps

```typescript
type AsFieldComponent<V> = JSXElementConstructor<AsComponentProps<V>> & { readsValue?: boolean };
/** By the name of `@ui.form.component`. */
type AsFieldComponents = Record<string, AsFieldComponent>;
/** By field type: `text`, `number`, `select`, … */
type AsTypeComponents = { text?: AsFieldComponent<string>; … } & AsFieldComponents;
```

`readsValue = false` on a component for an object, an array, a tuple or a union says that it does not use `value`: it then renders again only when something else of the field changes.

## For your own components

| Export            | What it does                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `classOf(value)`  | `className` from a text, an object with the names that are on, or a list of these, as `@ui.form.classes` and the hooks give it |
| `styleOf(styles)` | `style` from CSS text, an object with CSS or script names, or a list of both, as `@ui.form.styles` gives it                    |
| `cx(...names)`    | The names that are set, joined for `className`                                                                                 |

## Re-exports

From [`@atscript/ui`](/api/ui), for an app that imports nothing else of it:

- **Fields:** `fieldOf`, `isObjectField`, `isArrayField`, `isTupleField`, `isUnionField`, `variantLabel`, `isFieldRequired`, `isFieldHidden`, `isFieldDisabled`, `isFieldReadonly`, `hasFieldMeta`, `emptiedValue`, `joinPath`, `formatIndexedLabelParts`
- **Options:** `optKey`, `optLabel`, `optionValue`
- **Annotations:** `META_LABEL`, `UI_FORM_FN_LABEL`, `UI_FORM_OPTIONAL_MODE`
- **Settings of the app:** `setDefaultOptionalMode`, `getDefaultOptionalMode`, `resolveOptionalMode`, `setDefaultClientFactory`, `getDefaultClientFactory`, `resetDefaultClientFactory`
- **Types:** `FormDef`, `FormFieldDef`, `FieldPathOf`, `FieldValueAt`, `CreateFormDefOptions`, `ClientFactory`, `ClientFactoryOptions`, `TypedClientFactory`, `TOptionalMode`, `FormDiffOptions`, `FormFieldChange`, `FormRebaseOptions`, `FormUnionVariant`, `TFormAction`, `TFormEntryOptions`, `ValueHelpInfo`, `ValueHelpScope`, `ResolvedValueHelp`, `ValueText`, `ValueLabel`, `ValueLabelArrangement`, `UiT`, `UiTexts`, `UiTextParams`, `UiTranslate`, `UserTextT`

## See also

- [Forms](/forms/): the guide. [What stays the same between renders](/guide/react-renders).
- [`@atscript/react-wf`](/api/react-wf) and [`@atscript/react-aooth`](/api/react-aooth).
