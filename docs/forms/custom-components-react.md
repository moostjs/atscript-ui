---
outline: deep
framework: react
counterpart: /forms/custom-components
---

# Custom Field Components with React

A field component is a React component with the props `AsComponentProps<V>`: the value, `onChange`, and
everything the annotations, the form and the data say about the field, already resolved. This page shows how
to write one. How to register it, for a field type or by a name, is in [Customization](/forms/customization).

```tsx
import { AsFieldShell, useAsTextInput, type AsComponentProps } from "@atscript/react-form";

export function SlugInput(props: AsComponentProps<string>) {
  return (
    <AsFieldShell {...props}>
      <input
        {...useAsTextInput(props.value, props.onChange, props).inputProps}
        id={props.inputId}
        onBlur={props.onBlur}
        placeholder={props.placeholder}
        disabled={props.disabled}
        readOnly={props.readonly}
        aria-required={props.required || undefined}
        aria-invalid={!!props.error || undefined}
        aria-describedby={props.ariaDescribedBy}
      />
    </AsFieldShell>
  );
}
```

`<AsFieldShell>` is what the built-in inputs stand in: the label, the description, the error or the hint, the
buttons to unset or to remove the field. It takes the props of the field as they are.

## The props

The ones you will use most. The full list is in the
[`AsComponentProps` reference](/api/react-form#ascomponentprops-v).

| Prop                                           | What it is                                                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `value`                                        | The value; `undefined` while nothing is filled in                                                  |
| `onChange(value)`                              | Changes it, as an edit of the user                                                                 |
| `onBlur()`                                     | Call it when the focus leaves the control: validates, and tells the form of a changed value        |
| `emptiedValue`                                 | What to write when the user empties the control: `undefined`, `null`, `""` or `false`              |
| `error`                                        | The error to show, if any                                                                          |
| `label`, `description`, `hint`, `placeholder`  | The texts of the field, in the user's language                                                     |
| `disabled`, `readonly`, `required`             | Its state. For the star and `aria-required`, see [the rule](/forms/validation#the-required-marker) |
| `options`                                      | The options of a select or a radio group                                                           |
| `inputId`                                      | The id for the control: the label points to it                                                     |
| `ariaDescribedBy`                              | For `aria-describedby` of the control                                                              |
| `className`, `style`                           | For the root element: the place in the grid and `@ui.form.classes`. `<AsFieldShell>` sets them     |
| `path`, `name`                                 | Where the value is in the data, `items.0.sku`, and its last part                                   |
| `optional`, `optionalMode`, `onToggleOptional` | Whether the field can be unset, and how: [Optional fields](/forms/validation#optional-fields)      |
| `displayText()`                                | The value as text: [A value as text](#a-value-as-text)                                             |

What `@ui.form.attr` declares arrives as further props.

A control of one kind of value names it: `AsComponentProps<number>`. The value may be `undefined` in any case.

## Changing the value

- **Write a new object or array**, as with any state of React: `onChange([...tags, tag])`. The one you get is
  a copy; changing it in place changes nothing.
- **Write `emptiedValue` when the control was emptied.** A text input of an optional field then unsets it, and
  one of a required field writes `""`. See [Emptied inputs](/forms/validation#emptied-inputs).
- **`onBlur` once per visit.** It validates the field, and the form's `onChange` is called when the value is
  another one. For a control of several buttons or inputs, `useAsGroupUse(onBlur)` calls it, by its `groupProps`, when the user has
  left all of them.

### Text inputs

For a text, a password or a one-time code, spread the `inputProps` of `useAsTextInput(value, onChange, props)`:

- The text of an input method (Chinese, Japanese, Korean) stays whole: the value changes once, when a word is composed.
- A password or a one-time code stays out of the HTML of the page. React writes the `value` of an input into its
  attribute, where a tool that records the page finds it. The hook knows such a field by the `type` and the `autocomplete` of `props`.

`inputProps` has a `ref`. For one of your own, call both.

A plain `<input value={value ?? ""} onChange={…}>` works for any other text. For numbers, amounts and dates that are read and written as the user's language does, take
[`useAsNumberInput`, `useAsDecimalInput` (`useAsDecimal` in two inputs) and `useAsDate`](/api/react-form#inputs).

For a number input of your own, add [`onFocus={selectOnFocus}`](/api/react-form#focus): the value is selected as the
input gets the focus and stays so at the first click, so the next key replaces it, as in the built-in number inputs.

## A control of several elements

A palette of colors, as a radio group:

```tsx
import { AsFieldShell, useAsGroupUse, type AsComponentProps } from "@atscript/react-form";
import type { KeyboardEvent } from "react";

const PALETTE = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#0ea5e9"];
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function ColorSwatch(props: AsComponentProps<string>) {
  const { value, onChange, onBlur, disabled, readonly, inputId } = props;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + PALETTE.length) % PALETTE.length;
    event.currentTarget.parentElement!.querySelectorAll("button")[next]!.focus();
  }

  return (
    <AsFieldShell {...props}>
      <div
        {...useAsGroupUse(onBlur).groupProps}
        role="radiogroup"
        aria-label={props.label || props.name}
        aria-describedby={props.ariaDescribedBy}
        aria-required={props.required || undefined}
        aria-invalid={!!props.error || undefined}
      >
        {PALETTE.map((color, index) => (
          <button
            key={color}
            id={index === 0 ? inputId : undefined}
            type="button"
            role="radio"
            aria-label={color}
            aria-checked={value === color}
            disabled={disabled || readonly}
            style={{ backgroundColor: color, width: "2em", height: "2em" }}
            onClick={() => onChange(color)}
            onKeyDown={(event) => onKeyDown(event, index)}
          />
        ))}
      </div>
    </AsFieldShell>
  );
}
```

Name it on the field, and register the name:

```atscript
@meta.label 'Product'
export interface Product {
    @meta.label 'Name'
    name: string

    @meta.label 'Brand color'
    @ui.form.component 'color-swatch'
    brandColor: string
}
```

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { ColorSwatch } from "./color-swatch";
import { Product } from "./product.as";

const types = createDefaultTypes();
const components = { "color-swatch": ColorSwatch };

export function ProductForm() {
  const { def, formData } = useAsFormDef(Product);
  return <AsForm def={def} formData={formData} types={types} components={components} />;
}
```

Write the maps and the components outside of `ProductForm`. A component made while rendering is another one at
every render, and the field loses its focus: [What stays the same](/guide/react-renders).

## Without the shell {#bare-root}

A section header, a picture or a summary needs no label and no error. Put `className` and `style` on your own
root element, or the field has no place in the grid of the form:

```tsx
import type { AsComponentProps } from "@atscript/react-form";

export function Total({ className, style, value }: AsComponentProps<number>) {
  return (
    <output className={className} style={style}>
      {value ?? 0}
    </output>
  );
}
```

`<AsFieldShell>` can also give up its parts one by one: `chromeless` leaves out the label and the description,
`renderHeader` and `renderStatus` replace what is above and below the control, `afterInput` adds something
below it.

## Other values of the form

`useAsSibling(name)` reads and writes the field next to this one, in the same object or row.
`useAsValueAt(path)` takes the whole path from the root of the data.

```tsx
import { AsRef, useAsSibling, type AsComponentProps } from "@atscript/react-form";

export function CustomerPicker(props: AsComponentProps) {
  const [name] = useAsSibling<string>("customerName");
  return (
    <>
      <AsRef {...props} />
      {name && <p>Invoice for {name}</p>}
    </>
  );
}
```

The component renders again when that value changes. Setting one is an edit: the field shows no old error, change
tracking records it, and the form's `onChange` hears of it. Write fields of the form's type only: another path
is neither rendered nor validated.

## A value as text

A field that is read-only shows a text, not its code: the label of the option, Yes or No, the name behind a
foreign key. `displayText()` has it. It may arrive later, so follow it with `useTracked`, and only where the
text shows, as it can ask the server:

```tsx
import { useTracked, type AsComponentProps } from "@atscript/react-form";

export function ReadOnlyText({ displayText, className }: AsComponentProps) {
  return <p className={className}>{useTracked(displayText)}</p>;
}
```

## Components that hold other fields

A component for an object, an array or a union gets the field's definition as `field`, and renders the fields
inside with `<AsIterator>`, `<AsField>` or your own components. They keep their data, their validation and their
paths: `<AsField>`, which rendered yours, has already put it at the right place in the data.

Tabs instead of sections:

```atscript
@meta.label 'Account'
export interface Account {
    @meta.label 'Settings'
    @ui.form.component 'tabs'
    settings: {
        @meta.label 'Profile'
        profile: {
            firstName: string
            lastName: string
        }

        @meta.label 'Billing'
        billing: {
            plan: string
            seats: number
        }
    }
}
```

```tsx
import {
  AsIterator,
  isObjectField,
  META_LABEL,
  UI_FORM_FN_LABEL,
  useAsDescendantErrorCounts,
  useAsFieldScope,
  useAsVisibleFields,
  useTracked,
  type FormFieldDef,
  type AsComponentProps,
} from "@atscript/react-form";
import { useState } from "react";

export function Tabs({ field, className }: AsComponentProps) {
  const inner = isObjectField(field) ? field.objectDef : undefined;
  // Without the fields that are hidden now.
  const tabs = useAsVisibleFields(inner?.fields).filter(isObjectField);
  const [active, setActive] = useState(0);
  const tab = tabs[active] ?? tabs[0];
  return (
    <div className={className}>
      <div role="tablist">
        {tabs.map((item, index) => (
          <Tab key={item.path} field={item} active={item === tab} onOpen={() => setActive(index)} />
        ))}
      </div>
      {tab && <AsIterator key={tab.path} def={tab.objectDef} pathPrefix={tab.path} levels={1} />}
    </div>
  );
}
Tabs.readsValue = false;

function Tab(props: { field: FormFieldDef; active: boolean; onOpen: () => void }) {
  const { field, active, onOpen } = props;
  const { absolutePath, resolveProp } = useAsFieldScope();
  const label = useTracked(() => resolveProp<string>(field, UI_FORM_FN_LABEL, META_LABEL));
  const errors = useAsDescendantErrorCounts().get(absolutePath(field)) ?? 0;
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onOpen}>
      {label ?? field.name}
      {errors > 0 && ` (${errors})`}
    </button>
  );
}
```

- **`pathPrefix`** goes where the fields are in the data: `tab.objectDef` knows its own fields only.
- **`levels`** says how many sections your markup stands for. Sections and cards alternate by depth, and with
  `levels={1}` the ones inside look as they would inside the section you replaced.
- **`Tabs.readsValue = false`**: it does not use `value`, so it need not render at every key typed inside.
- **`useAsFieldScope()`** has functions about a field you do not render: its path, its annotations
  (`resolveProp`, also for annotations of your own), its value as text. They read the form as it is now, so call
  them in `useTracked` to follow it. Dynamic annotations need
  [the resolver](/forms/dynamic-fields#install-the-resolver).
- **Read `field` while rendering.** It can be another one while your component is on the page, for example when the
  form's type is read again in another language. Kept in `useState` or `useRef`, it has the old texts and dictionaries;
  in `useMemo` name it as a dependency.
- A hidden field loses no error: the banner of the form lists it
  ([Errors of hidden fields](/forms/validation#errors-of-hidden-fields)).

For the rest of what a container needs:

| For                                           | Take                                                                                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An optional object: switch it on and off      | [`useAsOptionalField(field)`](/api/react-form#useasoptionalfield-field)                                                                                    |
| Rows, positions, variants                     | [`useAsArray`, `useAsTuple`, `useAsUnion`](/api/react-form#useasarray-field-options); or render the field with `<AsField>` and get all of the built-in one |
| The section with its header, around your body | [`<AsCollapsible>`](/forms/collapsible-sections)                                                                                                           |
| What is open                                  | [`useAsNestedSections()`](/api/react-form#useasnestedsections-store)                                                                                       |

## A control outside of the type {#useascustomfield}

A value that is not a field of the form's type, a captcha for example, can still take part: its rules run at the
submit, and it is reset with the form.

```tsx
import { useAsCustomField } from "@atscript/react-form";
import { useState } from "react";

export function Terms() {
  const [accepted, setAccepted] = useState(false);
  const { error, onBlur } = useAsCustomField({
    path: "terms",
    value: accepted,
    onChange: (value) => setAccepted(!!value),
    rules: [(value) => value === true || "Please accept the terms"],
    resetValue: false,
  });
  return (
    <p>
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
    </p>
  );
}
```

Render it inside the form, in `renderAfter` of `<AsForm>` for example. The value is not in the data of
`onSubmit`: send it yourself.

## Checklist

- The control has `id={inputId}`, `aria-describedby={ariaDescribedBy}`, `aria-required` and `aria-invalid`.
  A group has a `role` and an `aria-label`.
- `disabled` and `readonly` are respected, and the control does not change the value then.
- `onBlur` is called once when the focus leaves the whole control.
- `props` go to `<AsFieldShell>` whole; of your own further props, take out those that must not land in the
  page: `data-…` and `aria-…` ones become attributes.

## See also

- [Customization](/forms/customization): where to register a component.
- [Your own UI](/forms/own-ui-react): a form of your own markup alone.
- [Collapsible Sections](/forms/collapsible-sections).
- [API: `@atscript/react-form`](/api/react-form).
