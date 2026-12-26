# React: a form without our components

Hooks keep the data, run the rules and find the texts; every element is yours. No `types`, no styles. Often less work: your inputs in [`types`](customization.md), or our fields in [your layout](own-ui.md).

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

```tsx
// src/order-page.tsx
import {
  AsFieldScope,
  AsFormRoot,
  fieldOf,
  isObjectField,
  useAsArray,
  useAsField,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  useAsTextInput,
  type FormFieldDef,
} from "@atscript/react-form";
import { Order } from "./order.as";

type Text = string | null | undefined;

function TextField({ field, index }: { field: FormFieldDef; index?: number }) {
  const props = useAsField<Text>(field);
  const { value, onChange, emptiedValue, error, inputId, errorId } = props;
  const write = (text: string) => onChange(text || (emptiedValue as Text));
  const { inputProps } = useAsTextInput(value, write, props);
  if (props.hidden) return null;
  return (
    <p>
      <label htmlFor={inputId}>
        {props.label} {index !== undefined && index + 1} {props.required && "*"}
      </label>
      <input
        {...inputProps}
        id={inputId}
        type={props.type}
        autoComplete={props.autocomplete}
        placeholder={props.placeholder}
        disabled={props.disabled}
        readOnly={props.readonly}
        aria-required={props.required || undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? errorId : undefined}
        onBlur={props.onBlur}
      />
      {error && (
        <em id={errorId} role="alert">
          {error}
        </em>
      )}
    </p>
  );
}

function ObjectFields({ field }: { field: FormFieldDef }) {
  const { title, hidden, error, position } = useAsField(field);
  if (hidden || !isObjectField(field)) return null;
  return (
    <fieldset>
      <legend>{title}</legend>
      <AsFieldScope position={position}>
        {field.objectDef.fields.map((inner) => (
          <TextField key={inner.path} field={inner} />
        ))}
      </AsFieldScope>
      {error && <em role="alert">{error}</em>}
    </fieldset>
  );
}

function ListFields({ field }: { field: FormFieldDef }) {
  const { title, hidden, error, position, singularLabel } = useAsField(field);
  const { rows, canAdd, canRemove, addItem } = useAsArray(field, {
    position,
    itemName: singularLabel,
  });
  if (hidden) return null;
  return (
    <fieldset>
      <legend>{title}</legend>
      <AsFieldScope position={position}>
        {rows.map((row) => (
          <div key={row.key}>
            <TextField field={row.field} index={row.index} />
            <button type="button" disabled={!canRemove} onClick={row.remove}>
              Remove
            </button>
          </div>
        ))}
      </AsFieldScope>
      <button type="button" disabled={!canAdd} onClick={() => addItem()}>
        Add {singularLabel}
      </button>
      {error && <em role="alert">{error}</em>}
    </fieldset>
  );
}

export function OrderPage({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  const form = useAsForm({ def, formData, onSubmit: save });
  return (
    <AsFormRoot form={form}>
      <form {...form.formProps}>
        <TextField field={fieldOf(def, "product")} />
        <ObjectFields field={fieldOf(def, "shipTo")} />
        <ListFields field={fieldOf(def, "serials")} />
        <FormMessage />
        <button type="submit">Save</button>
      </form>
    </AsFormRoot>
  );
}

function FormMessage() {
  const { formError, hiddenErrors } = useAsFormState();
  const texts = hiddenErrors.map((error) => `${error.label}: ${error.message}`);
  if (formError) texts.unshift(formError);
  return texts.length > 0 && <p role="alert">{texts.join(" ")}</p>;
}
```

| #   | Rule                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **One component for each field, with one `useAsField(field)`.** The field belongs to the form while it is on the page, and renders alone. What to do with each value: [customization.md](customization.md#what-the-control-has-to-do).                                         |
| 2   | **`<AsFieldScope position={position}>` around the fields of an object, list, tuple or union.** Without it they read and write at the wrong place. `useAsArray`, `useAsTuple`, `useAsUnion` take `{ position }` too. In a component that `<AsField>` renders neither is needed. |
| 3   | `value` of an object, list, tuple or union is `undefined`, unless `useAsField(field, { followValue: true })`.                                                                                                                                                                  |
| 4   | A field that you leave out is still checked: show `hiddenErrors`.                                                                                                                                                                                                              |
| 5   | A form from a server: go through `def.fields` with `key={field.path}` and choose the component by `field.type`.                                                                                                                                                                |
| 6   | After a reset the fields start anew with `key={useAsFormState().mountKey}` around them.                                                                                                                                                                                        |
| 7   | An optional input with a "Not set" of yours: show it while `isSet \|\| switchedOn`; an optional union: while `isSet \|\| editing` of `useAsUnion`. Else the input goes while the user empties it.                                                                              |

## Focus the first error

`useAsForm({ …, onError: focusFirstError })` and `<div ref={root}>` around the fields:

```tsx fragment
function focusFirstError() {
  requestAnimationFrame(() => {
    root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
```

## Hooks for the hard parts

| For                                      | Hook                                                                                                                               |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| numbers, amounts, dates                  | `useAsNumberInput`, `useAsDecimalInput`, `useAsDecimal`, `useAsDate`: [customization.md](customization.md#numbers-dates-passwords) |
| chips                                    | `useAsTags({ value, onChange, field, onBlur })`: `tags`, `marked`, `remove(index)`, `inputProps`                                   |
| "Not set", buttons to unset and remove   | `useAsFieldShell(props)`                                                                                                           |
| an optional field that you do not draw   | `useAsOptionalField(field)`: `enabled`, `toggle`                                                                                   |
| sections                                 | `useAsSection({ path, level })`: `isOpen`, `setOpen`, `errorCount`                                                                 |
| menu below a button                      | `useAsDropdown()`: `ref`, `isOpen`, `toggle`, `close`, `select`                                                                    |
| focus after "Remove", "Add", at a dialog | `removeRowKeepingFocus`, `focusNewFocusableAfter`, `useAsFocusFirstAfter`; [own-ui.md](own-ui.md#a-dialog-of-your-own)             |

## A picker

An input with a list below it, for a foreign key:

```tsx
// src/customer-picker.tsx
import {
  AsFieldShell,
  AsPickerPopup,
  useAsPicker,
  useAsRefPicker,
  useAsTextInput,
  type AsComponentProps,
} from "@atscript/react-form";
import { useRef } from "react";

export function CustomerPicker(props: AsComponentProps) {
  const picker = useAsRefPicker(props);
  const list = useAsPicker({
    items: picker.rows,
    getKey: (row) => row.key,
    isSelected: (row) => row.key === picker.selectedKey,
    onPick: (row) => picker.selectItem(row.row),
    open: picker.isOpen,
    onOpenChange: picker.setOpen,
    pending: picker.pending, // Enter picks no row of an earlier text
    onEnter: picker.searchNow,
  });
  const { inputProps } = useAsTextInput(picker.inputText, (text) => {
    picker.type(text);
    list.markFirst();
  });
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const control = (
    <div ref={anchor}>
      <input
        {...list.inputProps}
        {...inputProps}
        ref={input}
        id={props.inputId}
        disabled={props.disabled}
        readOnly={props.readonly}
        aria-invalid={!!props.error || undefined}
        aria-describedby={props.ariaDescribedBy}
        onFocus={picker.onFocus}
        onClick={() => picker.setOpen(true)}
        onBlur={picker.onBlur}
      />
      {picker.canClear && (
        <button type="button" aria-label="Clear" onClick={picker.clear}>
          ×
        </button>
      )}
    </div>
  );
  return (
    <AsFieldShell {...props} hideOptionalClear>
      <AsPickerPopup
        open={picker.isOpen}
        onClose={() => picker.setOpen(false)}
        anchor={control}
        anchorRef={anchor}
        inputRef={input}
      >
        {picker.failed && <p role="alert">The search failed. Press Enter to try again.</p>}
        <div {...list.listProps}>
          {picker.rows.map((row, index) => (
            <div key={row.key} {...list.getOptionProps(row, index)}>
              {row.label ?? row.code}
            </div>
          ))}
        </div>
      </AsPickerPopup>
    </AsFieldShell>
  );
}
```

- `status` is `"none"` when there is no list for this user: show a plain input then.
- Mark `[data-highlighted]` and `[data-state="checked"]` in your CSS.
- A list that opens marks the stored row, else none: Enter changes nothing until the user types or moves the mark.
