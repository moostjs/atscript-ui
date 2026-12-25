import type {
  ClientFactory,
  FormFieldChange,
  FormFieldDef,
  FormUnionVariant,
  TFormAction,
  TFormEntryOptions,
  TOptionalMode,
  ValueHelpInfo,
  ValueHelpScope,
} from "@atscript/ui";
import type { Component, Ref } from "vue";
import type { TAsFormSubmitResult } from "../composables/use-as-form";
import type { AsFormPatchHandle } from "@atscript/ui-core/form";

/**
 * Shared base props available to all custom form components.
 */
export interface TAsBaseComponentProps {
  /** Whether this component is disabled. */
  disabled?: boolean;
  /** Whether this component is hidden. */
  hidden?: boolean;
}

/**
 * Props contract for custom field components used with `AsForm` / `AsField`.
 *
 * Implement this interface in your UI components so that `AsField` can pass
 * all resolved field state (value, label, validation errors, etc.) as props.
 *
 * @typeParam V - The field value type
 * @typeParam TFormData - The full form data object type
 * @typeParam TFormContext - The external context object type
 */
export interface TAsComponentProps<V = unknown> extends TAsBaseComponentProps {
  /** Called on field blur — triggers validation. */
  onBlur: () => void;
  /** Validation error message for this field, if any. */
  error?: string;
  /**
   * Reactive model wrapping the field value. Bind with `v-model="model.value"`.
   *
   * An amount stored in the smallest unit (`@db.amount.minor`) is here text in the main one,
   * `"19.99"` for a stored `1999`; what you write is stored as `1999` again.
   */
  model: { value: V };
  /** Phantom field display value from `@meta.default` / `@ui.form.fn.value` (paragraphs, actions). `undefined` for data fields. */
  value?: unknown;
  /** Resolved field label from `@meta.label` or `@ui.form.fn.label`. */
  label?: string;
  /** Resolved field description from `@meta.description` or `@ui.form.fn.description`. */
  description?: string;
  /** Resolved hint text from `@ui.form.hint` or `@ui.form.fn.hint`. */
  hint?: string;
  /** Resolved placeholder from `@ui.form.placeholder` or `@ui.form.fn.placeholder`. */
  placeholder?: string;
  /** Resolved CSS class painting the prefix icon glyph from `@ui.form.prefix.icon`. Consumer manages safelist / preset coverage. Rendered as the leftmost adornment, before the `prefix` text. */
  prefixIcon?: string;
  /** Resolved CSS class painting the suffix icon glyph from `@ui.form.suffix.icon`. Consumer manages safelist / preset coverage. Rendered as the rightmost adornment, after the `suffix` text. */
  suffixIcon?: string;
  /** CSS class(es) from `@ui.form.classes` or `@ui.form.fn.classes`. */
  class?: Record<string, boolean> | string;
  /** Inline styles from `@ui.form.styles` or `@ui.form.fn.styles`. */
  style?: Record<string, string> | string;
  /**
   * Whether the field is optional (`name?: T`). Present in both optional modes (see `optionalMode`).
   * For a related row (`@db.rel.to`) in the form of a stored record: whether the record has none.
   */
  optional?: boolean | undefined;
  /**
   * Toggle an optional field on/off. `true` sets its default, else its empty value (`undefined` for
   * a number, a date or a reference: see `switchedOn`); `false` sets `undefined`.
   * Only present when `optional` is true — in both optional modes; the default inputs
   * offer their unset control only when `optionalMode` is `"technical"`. Absent for a related
   * row in the form of a stored record: it can be neither added nor removed.
   */
  onToggleOptional?: (enabled: boolean) => void;
  /**
   * `true` once the optional field was switched on while it has no value yet (a number, a date or
   * a reference starts empty), until its control calls `onBlur`: show the empty input, not "Not set".
   */
  switchedOn?: boolean;
  /**
   * How the form offers this optional field — set whenever `optional` is true
   * (`"technical"` for an object, array, tuple or union field). `"business"`: a
   * plain input — show no unset control and no "Not set" placeholder;
   * `"technical"`: the tri-state.
   */
  optionalMode?: TOptionalMode;
  /**
   * The value the input writes when the user empties it: `undefined` (unset —
   * a technical field, or any optional field on a create form), the field's
   * empty value on a business edit form (`""`, `null` or `false`), and on a
   * required field `""` (text, a string key) or `null`. A custom input writes
   * this when emptied.
   */
  emptiedValue?: unknown;
  /**
   * Whether the field shows as required — the `*`, `aria-required`
   * (`isFieldRequired`): the value the field is left with once
   * emptied is one the validator refuses (a union's variant: by the union's
   * rules), and the field is not read-only.
   */
  required?: boolean | undefined;
  /** Whether the field is read-only. */
  readonly?: boolean | undefined;
  /** The resolved field input type (e.g., `'text'`, `'select'`, `'checkbox'`). */
  type: string;
  /** Form action from `@ui.form.action`. Contains the action id and display label. */
  formAction?: TFormAction;
  /** The field name (last segment of the dot-separated path). */
  name?: string;
  /** The full FormFieldDef for advanced use cases. */
  field?: FormFieldDef;
  /** Resolved options for select/radio/checkbox fields. */
  options?: TFormEntryOptions[];
  /** Max length constraint from `@expect.maxLength`. */
  maxLength?: number;
  /** Autocomplete hint from `@ui.form.autocomplete`. */
  autocomplete?: string;
  /** Resolved title from `@ui.form.fn.title` / `@meta.label` for structure/array fields. */
  title?: string;
  /** Nesting level for structure/array fields. Root structure is 0, each nested structure/array increments by 1. */
  level?: number;
  /** Callback to remove this item from its parent array. Present when rendered inside an array. */
  onRemove?: () => void;
  /** Whether removal is allowed (respects minLength constraints). */
  canRemove?: boolean;
  /** Label for the remove button (from `@ui.array.remove.label`). */
  removeLabel?: string;
  /** Zero-based index when rendered as a direct array item. `undefined` otherwise. */
  arrayIndex?: number;
  /** Absolute dotted path to this field inside the form data. Empty string at the root. */
  path: string;
  /** Resolved value-help descriptor for FK ref fields (`@db.rel.FK` → `@db.http.path`). */
  valueHelp?: ValueHelpInfo;
  /**
   * The field's value as text, as a read-only field shows it
   * (`TFormState.displayText`): its option's label, `Yes` / `No`, a code
   * with its text, arranged (`Berlin (BER)`) — its `@ui.valueLabel`
   * sibling's, else its dictionary
   * row's (the code alone until it arrives) — else the value as text; `""`
   * for none. Call it where the text shows — a read-only field, the
   * reference field while it is not focused: the dictionary is read only
   * then, never while the field is edited. Reactive.
   */
  displayText: () => string;
  /** Singular label for array fields (`@ui.form.label.singular`) — used in "Add <singular>" affordances. */
  singularLabel?: string;
  /** Stable input element id, suitable for `<label :for>`. Co-resolved with `errorId` / `descId` so a11y wiring is consistent. Always populated by AsField. */
  inputId: string;
  /** Stable id for the error/hint container. Pair with `aria-describedby` (already resolved as `ariaDescribedBy`). Always populated by AsField. */
  errorId: string;
  /** Stable id for the description container. Always populated by AsField. */
  descId: string;
  /**
   * Stable id for the field's a11y status node — the screen-reader-only
   * "modified" announcement rendered by `AsFieldShell`'s `status` slot.
   * Always populated by AsField; a custom `status` slot that renders its own
   * node must put this id on it so `aria-describedby` still resolves.
   *
   * Optional in the type (unlike the `inputId` / `errorId` / `descId` trio) so
   * a standalone `AsFieldShell` mount may leave it out — the shell falls back
   * to `` `${inputId}-status` ``.
   */
  statusId?: string;
  /**
   * Pre-resolved `aria-describedby` target — `errorId` when error/hint is
   * present, else `descId`; `statusId` is appended (space-separated) while the
   * field is dirty, so AT reads the "modified" status together with the
   * error/description. `undefined` when there is nothing to point at.
   */
  ariaDescribedBy?: string;
  /**
   * Resolved currency code (post-sibling resolution).
   *
   * Resolution chain at AsField: `@db.amount.currency 'EUR'` literal →
   * `@db.amount.currency.ref 'fieldName'` sibling-field read → `undefined`. The same with
   * `@db.amount.minor` and `@db.amount.minor.ref`, where a currency whose digits are not known
   * is `undefined` too.
   * Useful for tooltips/titles (e.g. hovering an AsDecimal shell shows
   * "USD"). Note: when `prefix` is also resolved from currency, the
   * `currencyCode` here is the symbolic identifier; `prefix` carries
   * the locale-aware narrow symbol.
   */
  currencyCode?: string;
  /**
   * Resolved unit-of-measure code (post-sibling resolution).
   *
   * Resolution chain at AsField: `@db.unit 'kg'` literal →
   * `@db.unit.ref 'fieldName'` sibling-field read → `undefined`. Useful
   * for tooltips. Note: when `suffix` is also resolved from `@db.unit*`,
   * `unitCode` and `suffix` carry the same string.
   */
  unitCode?: string;
  /**
   * Decimal scale storage cap (the DB column's fractional-digit limit) —
   * raw second arg of `@db.column.precision precision, scale`. The
   * composables pad outgoing strings to this; for display, use `scale`
   * (which may be tighter due to currency natural digits).
   */
  precisionScale?: number;
  /**
   * Resolved input prefix adornment.
   *
   * Resolution chain at AsField: explicit `@ui.form.prefix 'value'` →
   * `@ui.form.prefix.ref 'fieldName'` sibling-field read → currency
   * symbol (locale-narrow form, when currency is resolved) → `undefined`.
   * Applied by AsInput, AsNumber, AsDecimal.
   */
  prefix?: string;
  /**
   * Resolved input suffix adornment.
   *
   * Resolution chain at AsField: explicit `@ui.form.suffix 'value'` →
   * `@ui.form.suffix.ref 'fieldName'` sibling-field read → unit code
   * (resolved `unitCode`) → `undefined`. Applied by AsInput, AsNumber,
   * AsDecimal.
   */
  suffix?: string;
  /**
   * The fraction digits the number is written with — `resolveMeasurement`'s
   * scale, the table cells' rule too; `undefined` when nothing declares one.
   * `useAsDecimal` edits at it, widened to the digits the value holds (up to
   * `precisionScale` when declared).
   */
  scale?: number;
  /**
   * Whether AsField found at least one adornment-driving annotation on
   * this field (`@db.amount.*`, `@db.unit*`, `@ui.form.prefix*`,
   * `@ui.form.suffix*`). Used by AsNumber / AsDecimal to keep the
   * merged-chrome shell visible even when a sibling-ref source is
   * currently empty — without this flag, the shell would flicker as
   * the user picks a source value.
   *
   * Always populated by AsField; defaults to `false` when no adornment
   * annotation is present on the prop.
   */
  hasAdornment?: boolean;
  /**
   * Whether this field has changed since the change-tracking baseline.
   *
   * `true` only when the enclosing `<AsForm>` has `track-changes` enabled AND
   * this field's value differs from the baseline; `false` (or absent) when
   * tracking is off. AsField resolves it from the change list and surfaces it
   * here so default components — and custom swaps — can drive a visual hook
   * (the default `AsFieldShell` paints a `data-dirty` attribute from it) without
   * re-deriving the predicate. Granularity matches the change list: object /
   * section containers light up via their leaves; whole-array fields exactly;
   * an array-ITEM field stays `false` (the array container lights up instead).
   */
  isDirty?: boolean;
}

/** What the default inputs of texts and numbers take besides. */
export interface TAsInputmodeProps {
  /**
   * The on-screen keyboard, from `@ui.form.attr 'inputmode', '...'` (attrs flow onto the component
   * as props). It wins over the one the input has by itself: `'text'` for a price with a minus.
   */
  inputmode?: "none" | "text" | "tel" | "url" | "email" | "numeric" | "decimal" | "search";
}

/**
 * What `AsRef`'s `trailing` slot (after the input) and `list-end` slot (after
 * the list) receive: enough for another picker of the same field — a dialog,
 * say — to commit through the field's one pick path.
 */
export interface TAsRefSlotProps {
  /** The text typed into the input; empty once the list closed. */
  searchText: string;
  /**
   * The one pick path: commits `row[targetField]`, writes the binding's fills
   * and validates the field. Hand it the row the user picked.
   */
  selectItem: (row: Record<string, unknown>) => void;
  /** The scope the field's picker searches with: the filter with the form's host values. */
  scope: ValueHelpScope;
  /** The client factory of the form (`<AsForm :client-factory>`), when it has one. */
  clientFactory?: ClientFactory;
  /** Closes the list (and puts the value's text back into the input). */
  close: () => void;
  /** Focuses the input without opening the list (e.g. when a dialog it opened closes). */
  focus: () => void;
}

/**
 * Public emits contract for custom field components used with `AsForm` /
 * `AsField`. Type your `defineEmits` against this interface so the
 * action-button surface stays compatible with the framework.
 *
 * `_V` is reserved for forward-compat with value-typed emits in Phase 4
 * (e.g. `(e: 'change-value', value: _V)`); the underscore prefix marks it
 * as deliberately unused under both biome and eslint conventions.
 *
 * @typeParam _V - The field value type (reserved for future emits)
 */
export interface TAsComponentEmits<_V = unknown> {
  /**
   * Action invocation — emitted by phantom action buttons. The form
   * routes the named action through its `@action` handler.
   */
  (e: "action", name: string): void;
}

export type { TAsChangeType } from "@atscript/ui-core/form";

/**
 * Type-to-component map for `AsForm`. Lists the built-in field types and
 * accepts additional custom types via index signature. Every key is optional:
 * a map may name only the types its forms use (a field whose type has no
 * entry renders a "No component" notice).
 *
 * Use {@link createDefaultTypes} to get a pre-built map with all defaults.
 */
export type TAsTypeComponents = {
  text?: Component;
  textarea?: Component;
  password?: Component;
  select?: Component;
  multiselect?: Component;
  tags?: Component;
  radio?: Component;
  checkbox?: Component;
  paragraph?: Component;
  action?: Component;
  object?: Component;
  array?: Component;
  union?: Component;
  tuple?: Component;
  ref?: Component;
  decimal?: Component;
  number?: Component;
  date?: Component;
  datetime?: Component;
  time?: Component;
} & Record<string, Component>;

/**
 * Union context provided by `AsUnion` via `UNION_CONTEXT_KEY`.
 * Consumed by `AsFieldShell` to render the variant picker inline with the
 * item's own header.
 */
export interface TAsUnionContext {
  /** All available union variant branches. */
  variants: FormUnionVariant[];
  /** Reactive index of the currently selected variant. */
  currentIndex: Ref<number>;
  /** Switch to a different variant (rewrites model data). */
  changeVariant: (index: number) => void;
}

/**
 * Public props contract for the standalone `AsCollapsible` section component.
 */
export interface TAsCollapsibleProps {
  title?: string;
  description?: string;
  /**
   * `useAsLevel()`: odd levels look like sections, even ones like cards. 0, a form that is an array
   * itself, is a card that starts open.
   */
  level: number;
  optional?: boolean;
  optionalEnabled?: boolean;
  /**
   * Sets the value from the built-in empty state, whose "Add …" button calls it.
   * Without it, or with an `empty` slot, there is no built-in empty state.
   */
  onAdd?: () => void;
  /** Disables the "Add …" button (a disabled / read-only field). */
  locked?: boolean;
  path: string;
  /** Shown at the top of the body, or with the empty state while the value is unset. */
  error?: string;
  /** Id of the error in the empty state; the "Add …" button refers to it. */
  errorId?: string;
  defaultOpen?: boolean;
  hidden?: boolean;
  arrayIndex?: number;
  /**
   * Whether the section this collapsible wraps has changed since the
   * change-tracking baseline. Forwarded by the structured defaults
   * (`AsObject` / `AsArray` / `AsTuple`) from their own `isDirty` prop, which
   * `AsField` resolves from the change list. `AsCollapsible` paints
   * `data-dirty=""` on its root and on its heading element ONLY — never on
   * descendants — so a dirty container does not make every child label inside
   * it look modified. Styling hook: `as-collapsible-section` /
   * `as-collapsible-island` / `as-collapsible-title*` (see
   * `@atscript/ui-styles`).
   */
  isDirty?: boolean;
}

/**
 * Slots exposed by `AsCollapsible` — all header slots render inside `<summary>`.
 */
export interface TAsCollapsibleSlots {
  "title-extras"(): unknown;
  badges(): unknown;
  actions(): unknown;
  body(): unknown;
  empty(): unknown;
}

/**
 * What a template ref to `<AsForm>` exposes. `TFormData` is the type of the
 * form's `formData` container (`typeof formData`); `<AsForm>` is a generic
 * component, so type the ref with this interface:
 * `const asForm = ref<AsFormExposed<typeof formData>>()`.
 *
 * The change-tracking members need `track-changes`; without it they return
 * empty (`isDirty` is `false`, `getPatch()` is `{}`).
 */
export interface AsFormExposed<TFormData = any> extends Pick<
  AsFormPatchHandle,
  "getPatch" | "getChanges" | "isDirtyPath" | "rebase" | "rebaseOnto"
> {
  /** Validate and submit, as the submit button does: emits `submit` or `error` and returns the outcome. */
  submit: () => TAsFormSubmitResult<TFormData>;
  /** Fire a form action as its button would: emits `action` (or `unsupported-action`) with the normalized data, not validated. */
  action: (name: string) => void;
  /** Return the fields to a new form's values and clear all errors (also re-baselines change tracking). */
  reset: () => Promise<void>;
  /**
   * Discard unsaved edits: return the fields to the change-tracking baseline
   * (the loaded data, or the last `rebase()` / `rebaseOnto()`) and clear their
   * errors, as `reset()` does. Does nothing when `track-changes` is off.
   */
  revert: () => Promise<void>;
  /** Clear all error state (per-field and the submit-time map behind the badges). */
  clearErrors: () => void;
  /** Set error messages by path (e.g. mapping a server 400). */
  setErrors: (errors: Record<string, string>) => void;
  /** `true` when change tracking is on and the data differs from the baseline. */
  readonly isDirty: boolean;
  /** Per-field change list (empty when tracking is off). */
  readonly changes: readonly FormFieldChange[];
}
