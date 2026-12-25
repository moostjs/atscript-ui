import type { CSSProperties, HTMLAttributes, JSXElementConstructor, ReactNode, Ref } from "react";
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

/**
 * The props `<AsField>` renders a field's component with: its value, and everything the field's
 * annotations, the form and the data say about it, resolved. Write a custom component against
 * them:
 *
 * ```tsx
 * function Stars({ value, onChange, onBlur }: AsComponentProps<number>) {
 *   return <button onClick={() => onChange((value ?? 0) + 1)} onBlur={onBlur}>{value}</button>;
 * }
 * ```
 *
 * What `@ui.form.attr` declares arrives as further props, and wins over those of the same name.
 *
 * @typeParam V - The type of the field's value
 */
export interface AsComponentProps<V = unknown> {
  /**
   * The field's value; `undefined` while nothing is filled in. An object or an array is a copy, a
   * new one after each change inside it. For a field without data (a paragraph, an action):
   * what it shows, from `@meta.default` / `@ui.form.fn.value`.
   *
   * An amount stored in the smallest unit (`@db.amount.minor`) is here text in the main one,
   * `"19.99"` for a stored `1999`; {@link onChange} takes the same.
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
  error?: string | undefined;
  /** Whether the field holds a value: neither `undefined` nor `null`. */
  isSet: boolean;
  /** The field's label, from `@meta.label` or `@ui.form.fn.label`. */
  label?: string | undefined;
  /** From `@meta.description` or `@ui.form.fn.description`. */
  description?: string | undefined;
  /** From `@ui.form.hint` or `@ui.form.fn.hint`. */
  hint?: string | undefined;
  /** From `@ui.form.placeholder` or `@ui.form.fn.placeholder`. */
  placeholder?: string | undefined;
  /** The class of the prefix icon (`@ui.form.prefix.icon`), the leftmost adornment. Your CSS has to contain it. */
  prefixIcon?: string | undefined;
  /** The class of the suffix icon (`@ui.form.suffix.icon`), the rightmost adornment. Your CSS has to contain it. */
  suffixIcon?: string | undefined;
  /**
   * For the root element: `@ui.form.classes` / `@ui.form.fn.classes`, the field's place in the
   * grid, and its state (`disabled`, `required`, `error`).
   */
  className: string;
  /** For the root element: `@ui.form.styles` / `@ui.form.fn.styles`. */
  style?: CSSProperties | undefined;
  /**
   * Whether the field is optional (`name?: T`), in both optional modes (see `optionalMode`). For a
   * related row (`@db.rel.to`) in the form of a stored record: whether the record has none.
   */
  optional?: boolean | undefined;
  /**
   * Switches an optional field on (its default, else its empty value: see `switchedOn`) and off
   * (`undefined`). Set when `optional` is true; the default inputs offer it only when `optionalMode` is `"technical"`.
   * Not set for a related row in the form of a stored record: it can be neither added nor removed.
   */
  onToggleOptional?: ((enabled: boolean) => void) | undefined;
  /**
   * `true` once the optional field was switched on while it has no value yet (a number, a date or
   * a reference starts empty), until its control calls `onBlur`: show the empty input, not "Not set".
   */
  switchedOn?: boolean | undefined;
  /**
   * How the form offers this optional field; set when `optional` is true (`"technical"` for an
   * object, array, tuple or union). `"business"`: a plain input, without an unset control and a
   * "Not set" placeholder; `"technical"`: with both.
   */
  optionalMode?: TOptionalMode | undefined;
  /**
   * What an input writes when the user empties it: `undefined`, `null`, `""` or `false`, by the
   * field's type, its optional mode and whether the form edits a stored record.
   */
  emptiedValue?: unknown;
  /** Whether to mark the field as required: emptied, it would not validate, and it is not read-only. */
  required?: boolean | undefined;
  /** Whether the field is disabled. */
  disabled?: boolean | undefined;
  /** Whether the field is hidden. */
  hidden?: boolean | undefined;
  /** Whether the field is read-only. */
  readonly?: boolean | undefined;
  /** The field's type: `"text"`, `"select"`, `"checkbox"`, … */
  type: string;
  /** From `@ui.form.action`: the action's id and its label. */
  formAction?: TFormAction | undefined;
  /** The field's name, the last segment of its path. */
  name: string;
  /** The field's definition, for what the other props do not say. */
  field: FormFieldDef;
  /** The options of a select, radio or multi-select field. */
  options?: TFormEntryOptions[] | undefined;
  /** From `@expect.maxLength`. */
  maxLength?: number | undefined;
  /** From `@ui.form.autocomplete`. */
  autocomplete?: string | undefined;
  /**
   * The on-screen keyboard, from `@ui.form.attr 'inputmode', '...'`. In the inputs of texts and
   * numbers it wins over the one the input has by itself: `'text'` for a price with a minus.
   */
  inputmode?: HTMLAttributes<HTMLElement>["inputMode"];
  /** The title of a field that holds others, from `@ui.form.fn.title` / `@meta.label`. */
  title?: string | undefined;
  /** How deep a field that holds others is nested: the form's own object is 0. */
  level?: number | undefined;
  /** Removes this row from its array; set for a row only. */
  onRemove?: (() => void) | undefined;
  /** Whether the array may lose a row (`@expect.minLength`). */
  canRemove?: boolean | undefined;
  /** The name of the button that removes the row (`@ui.array.remove.label`). */
  removeLabel?: string | undefined;
  /** The row's index in its array, from 0. */
  arrayIndex?: number | undefined;
  /** Where the value is in the form's data, dotted; `""` for the form's own object. */
  path: string;
  /** The dictionary a reference field picks from (`@db.rel.FK`, `@ui.valueHelp`). */
  valueHelp?: ValueHelpInfo | undefined;
  /**
   * The value as text, as a read-only field shows it: the option's label, Yes or No, a code with
   * its dictionary text. `const text = useTracked(displayText)` follows a text that arrives later.
   * Read it only where the text shows: it may ask the server for the dictionary's row.
   */
  displayText: () => string;
  /** What one row of an array is called (`@ui.form.label.singular`), as in "Add address". */
  singularLabel?: string | undefined;
  /** The id for the input, which the label points to. */
  inputId: string;
  /** The id for the element with the error or the hint. */
  errorId: string;
  /** The id for the element with the description. */
  descId: string;
  /** The id for the element that says "modified" to a screen reader. */
  statusId?: string | undefined;
  /** The input's `aria-describedby`: the ids above of what shows now. */
  ariaDescribedBy?: string | undefined;
  /** The currency of an amount (`@db.amount.currency`, `@db.amount.minor`, or the field its `.ref` names). */
  currencyCode?: string | undefined;
  /** The unit of a quantity (`@db.unit`, or the field its `.ref` names). */
  unitCode?: string | undefined;
  /** How many decimals the database stores (`@db.column.precision`). */
  precisionScale?: number | undefined;
  /** What stands before the input: `@ui.form.prefix`, the field its `.ref` names, else the currency's symbol. */
  prefix?: string | undefined;
  /** What stands after the input: `@ui.form.suffix`, the field its `.ref` names, else the unit. */
  suffix?: string | undefined;
  /** How many decimals the number is written with; `undefined` when nothing declares it. */
  scale?: number | undefined;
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
export type AsFieldComponent<V = unknown> = JSXElementConstructor<AsComponentProps<V>> & {
  readsValue?: boolean;
};

/** Components by the name `@ui.form.component` gives. `never`: of any value type. */
export type AsFieldComponents = Record<string, AsFieldComponent<never>>;

/**
 * Components by field type: the built-in ones, and your own of `@ui.form.type`. A map may leave
 * out what its forms do not use; a field whose type has none shows a notice.
 *
 * The types that always hold one kind of value ask for a component that takes it. The value of
 * the others (a select, a date, a decimal) depends on the field.
 *
 * `createDefaultTypes()` returns one with all defaults.
 */
export type AsTypeComponents = {
  text?: AsFieldComponent<string>;
  textarea?: AsFieldComponent<string>;
  password?: AsFieldComponent<string>;
  select?: AsFieldComponent<never>;
  multiselect?: AsFieldComponent<never>;
  tags?: AsFieldComponent<never>;
  radio?: AsFieldComponent<never>;
  checkbox?: AsFieldComponent<boolean>;
  paragraph?: AsFieldComponent<never>;
  action?: AsFieldComponent<never>;
  object?: AsFieldComponent<never>;
  array?: AsFieldComponent<never>;
  union?: AsFieldComponent<never>;
  tuple?: AsFieldComponent<never>;
  ref?: AsFieldComponent<never>;
  decimal?: AsFieldComponent<never>;
  number?: AsFieldComponent<number>;
  date?: AsFieldComponent<never>;
  datetime?: AsFieldComponent<never>;
  time?: AsFieldComponent<never>;
} & AsFieldComponents;

/** What `renderTrailing` and `renderListEnd` of `<AsRef>` get: enough for another picker of the same field, such as a dialog. */
export interface AsRefRenderState {
  /** The text typed into the input; empty once the list closed. */
  searchText: string;
  /** Picks a row: commits its value, fills the fields the binding names, validates. */
  selectItem: (row: Record<string, unknown>) => void;
  /** What the field's list is narrowed to: the binding's filter with the values of the form. */
  scope: ValueHelpScope;
  /** The form's own client factory, when it has one. */
  clientFactory?: ClientFactory | undefined;
  /** Closes the list and puts the value's text back into the input. */
  close: () => void;
  /** Focuses the input without opening the list, for when a dialog closes. */
  focus: () => void;
}

/** The props of `<AsCollapsible>`, a section of a form that opens and closes. */
export interface AsCollapsibleProps {
  title?: string | undefined;
  description?: string | undefined;
  /** `useAsLevel()`: odd levels look like sections, even ones like cards. 0, a form that is an array itself, is a card that starts open. */
  level: number;
  /** Where the section is in the form's data: its key among the open sections. */
  path: string;
  /** Starts open. */
  defaultOpen?: boolean | undefined;
  optional?: boolean | undefined;
  /** Whether the optional value is set. While it is not, {@link empty} or the "Add …" button shows. */
  optionalEnabled?: boolean | undefined;
  /** Sets the value: what the built-in "Add …" button calls. Without it there is no such button. */
  onAdd?: (() => void) | undefined;
  /** Disables the "Add …" button. */
  locked?: boolean | undefined;
  /** Shown above the body, or below the empty state. */
  error?: string | undefined;
  errorId?: string | undefined;
  hidden?: boolean | undefined;
  arrayIndex?: number | undefined;
  /** Marks the section as changed; its fields mark themselves. */
  isDirty?: boolean | undefined;
  className?: string | undefined;
  /** The `<details>` element; `null` while the empty state shows. */
  ref?: Ref<HTMLDetailsElement> | undefined;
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
