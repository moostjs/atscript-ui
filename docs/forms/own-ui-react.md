---
description: Write every element of a React form yourself, headless and without our components on the page - with hooks for the data, the rules and the errors - for a design system or a custom look.
framework: react
counterpart: /forms/own-ui-vue
---

# Hooks Only with React

You can write all elements of a form yourself, for example with the components of your design system. The hooks keep the data, run the rules and find the texts. No component of ours that draws something is on the page, and you need no types map and no styles.

::: tip This is the most work
Often your own inputs in [the `types` map](./customization#all-fields-of-a-kind) are enough: write each one once, and every form uses it. To place our fields yourself, see [A Form in Your Own Layout](./own-ui).
:::

This order is the example of the page:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        street: string

        @meta.label 'City'
        city: string
    }

    @meta.label 'Serial numbers'
    @ui.form.label.singular 'serial number'
    serials: string[]
}
```

## A field {#hooks-only}

`useAsField(field)` gives you what our components get as props:

```tsx
// src/text-field.tsx
import { useAsField, useAsTextInput, type FormFieldDef } from "@atscript/react-form";

type Text = string | null | undefined;

export function TextField({ field, index }: { field: FormFieldDef; index?: number }) {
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
```

What to do with each value is in [What the control has to do](./custom-components#the-props). The field belongs to the form as long as this component is on the page, and it renders alone: typing in one field does not render the others.

## An object

The fields in an object have to know where they are in the data. `useAsField` of the object gives you its `position`, and `<AsFieldScope>` hands it on. It draws nothing:

```tsx
// src/object-fields.tsx
import { AsFieldScope, isObjectField, useAsField, type FormFieldDef } from "@atscript/react-form";
import { TextField } from "./text-field";

export function ObjectFields({ field }: { field: FormFieldDef }) {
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
```

::: warning Without the position the values go to the wrong place
`city` is then a field of the order, not of `shipTo`. The same holds for a list, a tuple and a union.
:::

`value` of an object or a list is `undefined` here, because the component would render at each key typed in it. A control that needs the whole value, such as a list of chips, asks for it: `useAsField(field, { followValue: true })`.

For an optional input with a "Not set" of yours, write `(isSet || switchedOn) && <input … />`: the input stays while the user empties it. In an optional union it is `isSet || editing` of `useAsUnion`.

## A list

`useAsArray` has the rows, and takes the `position` too:

```tsx
// src/list-fields.tsx
import { AsFieldScope, useAsArray, useAsField, type FormFieldDef } from "@atscript/react-form";
import { TextField } from "./text-field";

export function ListFields({ field }: { field: FormFieldDef }) {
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
```

`useAsTuple(field, { position })` and `useAsUnion(field, { position })` work the same way. What they return, and how to keep the focus after "Remove", is in [Your Own Array, Union or Tuple](./own-structures).

## The page

```tsx
// src/order-page.tsx
import { AsFormRoot, fieldOf, useAsForm, useAsFormDef, useAsFormState } from "@atscript/react-form";
import { ListFields } from "./list-fields";
import { ObjectFields } from "./object-fields";
import { Order } from "./order.as";
import { TextField } from "./text-field";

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

An app needs one such component for each kind of field that it uses. When a form comes from a server, you do not know its fields by name: go through `def.fields`, and choose the component by `field.type`.

## Focus the first error

After a submit with errors, the focus should be at the first one. Your inputs have `aria-invalid`, and that finds it. Put `<div ref={root}>` around the fields, and add `onError`:

```tsx fragment
const root = useRef<HTMLDivElement>(null);
const form = useAsForm({ def, formData, onSubmit: save, onError: focusFirstError });

function focusFirstError() {
  // the errors are on the page in the next frame
  requestAnimationFrame(() => {
    root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
```

## Hooks for the hard parts

| For                                                    | Hook                                                                          |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| numbers and amounts, written as in the user's language | [`useAsNumberInput`, `useAsDecimalInput`](/api/react-form-controls#inputs)    |
| dates and times                                        | [`useAsDate`](/api/react-form-controls#inputs)                                |
| a dropdown with its keys and its `aria-…` attributes   | [`useAsPicker`](/api/react-form-controls#pickers)                             |
| chips                                                  | [`useAsTags`](/api/react-form-controls#pickers)                               |
| a record from your server, with a search               | [`useAsRefPicker`](/api/react-form-controls#pickers)                          |
| "Not set", and the buttons to unset or remove a field  | [`useAsFieldShell`](/api/react-form#useasfieldshell-props)                    |
| sections that open and close                           | [`useAsSection`, `useAsNestedSections`](/api/react-form#useassection-options) |
| where the focus goes when a row or an input goes away  | [Focus](/api/react-form-controls#focus)                                       |

They return props for your elements, and draw nothing.

## Next steps

- [A Form in Your Own Layout](./own-ui): reset, a busy form, a dialog
- [What Stays the Same](/guide/react-renders#reading-the-form-while-rendering): the state of the form in other components
- [All hooks](/api/react-form)
