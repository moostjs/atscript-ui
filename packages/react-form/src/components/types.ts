import type { CSSProperties, JSXElementConstructor, ReactNode, Ref } from "react";
import type {
  ClientFactory,
  FormFieldDef,
  TFormAction,
  TFormEntryOptions,
  TOptionalMode,
  ValueHelpInfo,
  ValueHelpScope,
} from "@atscript/ui";

export type { TAsChangeType } from "@atscript/ui-core/form";

/** Props every custom form component gets. */
export interface TAsBaseComponentProps {
  /** Whether this component is disabled. */
  disabled?: boolean;
  /** Whether this component is hidden. */
  hidden?: boolean;
}

/**
 * The props `<AsField>` renders a field's component with: its value, and everything the field's
 * annotations, the form and the data say about it, resolved. Write a custom component against
 * them:
 *
 * ```tsx
 * function Stars({ value, onChange, onBlur }: TAsComponentProps<number>) {
 *   return <button onClick={() => onChange((value ?? 0) + 1)} onBlur={onBlur}>{value}</button>;
 * }
 * ```
 *
 * What `@ui.form.attr` declares arrives as further props, and wins over those of the same name.
 *
 * @typeParam V - The type of the field's value
 */
export interface TAsComponentProps<V = unknown> extends TAsBaseComponentProps {
  /**
   * The field's value; `undefined` while nothing is filled in. An object or an array is a copy, a
   * new one after each change inside it. For a field without data (a paragraph, an action):
   * what it shows, from `@meta.default` / `@ui.form.fn.value`.
   */
  value: V | undefined;
  /**
   * Changes the value, as an edit of the user: {@link emptiedValue} when the control was emptied.
   * It may be called several times before the component renders again; the last one counts.
   */
  // A method, which TypeScript compares loosely: a map can hold components of any value type.
  onChange(this: void, value: V | undefined): void;
  /** Call it when focus leaves the control: validates, and tells the form of a changed value. */
  onBlur: () => void;
  /** Runs a form action, as its button does: `onAction` of the form gets it. */
  onAction: (name: string) => void;
  /** The error shown for this field, if any. */
  error?: string;
  /** Whether the field holds a value: neither `undefined` nor `null`. */
  isSet: boolean;
  /** The field's label, from `@meta.label` or `@ui.form.fn.label`. */
  label?: string;
  /** From `@meta.description` or `@ui.form.fn.description`. */
  description?: string;
  /** From `@ui.form.hint` or `@ui.form.fn.hint`. */
  hint?: string;
  /** From `@ui.form.placeholder` or `@ui.form.fn.placeholder`. */
  placeholder?: string;
  /** The class of the prefix icon (`@ui.form.prefix.icon`), the leftmost adornment. Your CSS has to contain it. */
  prefixIcon?: string;
  /** The class of the suffix icon (`@ui.form.suffix.icon`), the rightmost adornment. Your CSS has to contain it. */
  suffixIcon?: string;
  /**
   * For the root element: `@ui.form.classes` / `@ui.form.fn.classes`, the field's place in the
   * grid, and its state (`disabled`, `required`, `error`).
   */
  className: string;
  /** For the root element: `@ui.form.styles` / `@ui.form.fn.styles`. */
  style?: CSSProperties;
  /** Whether the field is optional (`name?: T`), in both optional modes (see `optionalMode`). */
  optional?: boolean;
  /**
   * Switches an optional field on (its default value) and off (`undefined`). Set when `optional`
   * is true; the default inputs offer it only when `optionalMode` is `"technical"`.
   */
  onToggleOptional?: (enabled: boolean) => void;
  /**
   * How the form offers this optional field; set when `optional` is true (`"technical"` for an
   * object, array, tuple or union). `"business"`: a plain input, without an unset control and a
   * "Not set" placeholder; `"technical"`: with both.
   */
  optionalMode?: TOptionalMode;
  /**
   * What an input writes when the user empties it: `undefined`, `null`, `""` or `false`, by the
   * field's type, its optional mode and whether the form edits a stored record.
   */
  emptiedValue?: unknown;
  /** Whether to mark the field as required: emptied, it would not validate, and it is not read-only. */
  required?: boolean;
  /** Whether the field is read-only. */
  readonly?: boolean;
  /** The field's type: `"text"`, `"select"`, `"checkbox"`, … */
  type: string;
  /** From `@ui.form.action`: the action's id and its label. */
  formAction?: TFormAction;
  /** The field's name, the last segment of its path. */
  name: string;
  /** The field's definition, for what the other props do not say. */
  field: FormFieldDef;
  /** The options of a select, radio or multi-select field. */
  options?: TFormEntryOptions[];
  /** From `@expect.maxLength`. */
  maxLength?: number;
  /** From `@ui.form.autocomplete`. */
  autocomplete?: string;
  /** The title of a field that holds others, from `@ui.form.fn.title` / `@meta.label`. */
  title?: string;
  /** How deep a field that holds others is nested: the form's own object is 0. */
  level?: number;
  /** Removes this row from its array; set for a row only. */
  onRemove?: () => void;
  /** Whether the array may lose a row (`@expect.minLength`). */
  canRemove?: boolean;
  /** The label of the remove button. */
  removeLabel?: string;
  /** The row's index in its array, from 0. */
  arrayIndex?: number;
  /** Where the value is in the form's data, dotted; `""` for the form's own object. */
  path: string;
  /** The dictionary a reference field picks from (`@db.rel.FK`, `@ui.valueHelp`). */
  valueHelp?: ValueHelpInfo;
  /**
   * The value as text, as a read-only field shows it: the option's label, Yes or No, a code with
   * its dictionary text. `const text = useTracked(displayText)` follows a text that arrives later.
   * Read it only where the text shows: it may ask the server for the dictionary's row.
   */
  displayText: () => string;
  /** What one row of an array is called (`@ui.form.label.singular`), as in "Add address". */
  singularLabel?: string;
  /** The id for the input, which the label points to. */
  inputId: string;
  /** The id for the element with the error or the hint. */
  errorId: string;
  /** The id for the element with the description. */
  descId: string;
  /** The id for the element that says "modified" to a screen reader. */
  statusId?: string;
  /** The input's `aria-describedby`: the ids above of what shows now. */
  ariaDescribedBy?: string;
  /** The currency of an amount (`@db.amount.currency`, or the field its `.ref` names). */
  currencyCode?: string;
  /** The unit of a quantity (`@db.unit`, or the field its `.ref` names). */
  unitCode?: string;
  /** How many decimals the database stores (`@db.column.precision`). */
  precisionScale?: number;
  /** What stands before the input: `@ui.form.prefix`, the field its `.ref` names, else the currency's symbol. */
  prefix?: string;
  /** What stands after the input: `@ui.form.suffix`, the field its `.ref` names, else the unit. */
  suffix?: string;
  /** How many decimals the number is written with; `undefined` when nothing declares it. */
  scale?: number;
  /**
   * Whether the field declares a currency, a unit, a prefix or a suffix. They may be empty at the
   * moment, when they come from another field: keep their place.
   */
  hasAdornment: boolean;
  /**
   * Whether the field differs from the loaded data. Always `false` without `trackChanges`, and
   * for a row of an array: the array is what changed.
   */
  isDirty: boolean;
}

/**
 * A component for a field. One for an object, an array, a tuple or a union that does not use
 * `value` can say so with `MyComponent.readsValue = false`: it then gets no `value`, and does not
 * render again for every change inside it. The fields inside render on their own.
 */
export type TAsFieldComponent<V = unknown> = JSXElementConstructor<TAsComponentProps<V>> & {
  readsValue?: boolean;
};

/** Components by the name `@ui.form.component` gives. `never`: of any value type. */
export type TAsFieldComponents = Record<string, TAsFieldComponent<never>>;

/**
 * Components by field type: the built-in ones, and your own of `@ui.form.type`. A map may leave
 * out what its forms do not use; a field whose type has none shows a notice.
 *
 * The types that always hold one kind of value ask for a component that takes it. The value of
 * the others (a select, a date, a decimal) depends on the field.
 *
 * `createDefaultTypes()` returns one with all defaults.
 */
export type TAsTypeComponents = {
  text?: TAsFieldComponent<string>;
  textarea?: TAsFieldComponent<string>;
  password?: TAsFieldComponent<string>;
  select?: TAsFieldComponent<never>;
  multiselect?: TAsFieldComponent<never>;
  tags?: TAsFieldComponent<never>;
  radio?: TAsFieldComponent<never>;
  checkbox?: TAsFieldComponent<boolean>;
  paragraph?: TAsFieldComponent<never>;
  action?: TAsFieldComponent<never>;
  object?: TAsFieldComponent<never>;
  array?: TAsFieldComponent<never>;
  union?: TAsFieldComponent<never>;
  tuple?: TAsFieldComponent<never>;
  ref?: TAsFieldComponent<never>;
  decimal?: TAsFieldComponent<never>;
  number?: TAsFieldComponent<number>;
  date?: TAsFieldComponent<never>;
  datetime?: TAsFieldComponent<never>;
  time?: TAsFieldComponent<never>;
} & TAsFieldComponents;

/** What `renderTrailing` and `renderListEnd` of `<AsRef>` get: enough for another picker of the same field, such as a dialog. */
export interface TAsRefSlotProps {
  /** The text typed into the input; empty once the list closed. */
  searchText: string;
  /** Picks a row: commits its value, fills the fields the binding names, validates. */
  selectItem: (row: Record<string, unknown>) => void;
  /** What the field's list is narrowed to: the binding's filter with the values of the form. */
  scope: ValueHelpScope;
  /** The form's own client factory, when it has one. */
  clientFactory?: ClientFactory;
  /** Closes the list and puts the value's text back into the input. */
  close: () => void;
  /** Focuses the input without opening the list, for when a dialog closes. */
  focus: () => void;
}

/** The props of `<AsCollapsible>`, a section of a form that opens and closes. */
export interface TAsCollapsibleProps {
  title?: string;
  description?: string;
  /** `useAsLevel()`: odd levels look like sections, even ones like cards. 0 is always open. */
  level: number;
  /** Where the section is in the form's data: its key among the open sections. */
  path: string;
  /** Starts open. */
  defaultOpen?: boolean;
  optional?: boolean;
  /** Whether the optional value is set. While it is not, {@link empty} or the "Add …" button shows. */
  optionalEnabled?: boolean;
  /** Sets the value: what the built-in "Add …" button calls. Without it there is no such button. */
  onAdd?: () => void;
  /** Disables the "Add …" button. */
  locked?: boolean;
  /** Shown above the body, or below the empty state. */
  error?: string;
  errorId?: string;
  hidden?: boolean;
  arrayIndex?: number;
  /** Marks the section as changed; its fields mark themselves. */
  isDirty?: boolean;
  className?: string;
  /** The `<details>` element; `null` while the empty state shows. */
  ref?: Ref<HTMLDetailsElement>;
  /** Next to the title. */
  titleExtras?: ReactNode;
  badges?: ReactNode;
  /** Buttons at the end of the header. */
  actions?: ReactNode;
  /** Instead of the built-in empty state. */
  empty?: ReactNode;
  /** The body. */
  children?: ReactNode;
}
