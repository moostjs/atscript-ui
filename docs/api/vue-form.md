---
framework: vue
counterpart: /api/react-form
---

# @atscript/vue-form

Vue 3 form library backed by `@atscript/ui`. Three tiers of components, ~30 composables, two factories, and one auto-resolver entry. Every Tier-1 component you tag (`<AsForm>`, `<AsField>`, `<AsIterator>`) wraps a public composable, so apps can drop the renderer and rebuild their own form root without losing functionality.

## Contents

- [Tier 1 — Primary components](#tier-1-primary-components)
- [Tier 2 — Default field components](#tier-2-default-field-components)
- [Factories](#factories)
- [Composables — form / state](#composables-form-state)
- [Composables — change tracking](#composables-change-tracking)
- [Composables — field & structure](#composables-field-structure)
- [Composables — custom container renderers](#composables-custom-container-renderers)
- [Composables — value help / dropdown](#composables-value-help-dropdown)
- [Composables — choreography](#composables-choreography)
- [Composables — date / number / decimal](#composables-date-number-decimal)
- [Composables — context / utility](#composables-context-utility)
- [Component prop & emit types](#component-prop-emit-types)
- [Other types](#other-types)

## Tier 1 — Primary components {#tier-1-primary-components}

Imported automatically by `AsResolver()` (see [@atscript/ui-styles](/api/ui-styles)).

### `AsForm`

Top-level form renderer.

**Props** (subset — see `useAsForm` for full reactive contract):

```typescript
interface AsFormProps {
  def: FormDef;
  formData?: { value: unknown };
  formContext?: unknown;
  types: TAsTypeComponents;
  components?: Record<string, Component>;
  errors?: Record<string, string | undefined>;
  firstValidation?: "on-change" | "touched-on-blur" | "on-blur" | "on-submit";
  hideRootTitle?: boolean;
  /** Start the form's sections open. Default: closed. See [Sections open from the start](/forms/nested-objects#sections-open-from-the-start). */
  defaultOpenSections?: boolean;
  /** How optional scalar fields are offered: `"business"` (plain input) or `"technical"` ("Not set" tri-state). Unset: the app-wide default ([`setDefaultOptionalMode`](/api/ui#optional-fields), else `"business"`). A field's `@ui.form.optionalMode` wins. Read when the fields mount. See [Optional fields](/forms/validation#optional-fields). */
  optionalMode?: TOptionalMode;
  hideSubmit?: boolean;
  /** Freeze the form (`inert` + overlay); keyboard focus comes back when it ends. See [Hide props](/forms/customization#hide-props). */
  loading?: boolean;
  clientFactory?: ClientFactory;
  /** Opt into change tracking. OFF by default = zero overhead. Unlocks `isDirty` / `changes` / `getPatch` on slots, the `defineExpose` surface, and [`useAsFormPatch()`](#useasformpatch). See [Change tracking](/forms/change-tracking). */
  trackChanges?: boolean;
}
```

Other attributes (`id`, `class`, `data-…`) go to the `<form>`. Its `method` is `post` unless you pass another one. The form submits through `@submit`; `method` and `action` count only on a page rendered by a server, until its script runs: a GET would write what was typed, a password too, into the address.

**Expose** (template ref): alongside the form's own controls, the instance carries error control — `clearErrors()`, `setErrors(errors)` (see [External errors](/forms/validation#external-errors)) — `action(name)` (fires a form action as its button would — emits `action` / `unsupported-action` with the normalized data) and the change-tracking surface — `submit()`, `reset()` ([what it does](/forms/validation#what-reset-does)), `revert()` (discards unsaved edits — [details](/forms/change-tracking#discard-changes-revert)), `isDirty`, `changes`, `getPatch(opts?)`, `getChanges()`, `rebase()`, `rebaseOnto(upstream, opts?)`. When `track-changes` is off these are safe no-ops (`isDirty` is `false`, `getPatch()` returns `{}`, `rebaseOnto()` returns an empty result, `revert()` does nothing). See [Change tracking — parent template ref](/forms/change-tracking#parent-template-ref-the-defineexpose-surface).

`submit()` returns the outcome next to the event it emits — `{ ok: true, data }` or `{ ok: false, errors }` (`TAsFormSubmitResult`, see [The outcome of `submit()`](/forms/validation#the-outcome-of-submit)) — and the exposed surface is exported as `AsFormExposed<TFormData>`. `<AsForm>` is a generic component, so `InstanceType<typeof AsForm>` does not compile; type the ref with the interface:

```ts
import { ref } from "vue";
import { createAsFormDef, type AsFormExposed } from "@atscript/vue-form";

const { def, formData } = createAsFormDef(Product);
const asForm = ref<AsFormExposed<typeof formData>>();
```

```typescript
interface AsFormExposed<TFormData = any> {
  submit: () => TAsFormSubmitResult<TFormData>;
  action: (name: string) => void;
  reset: () => Promise<void>;
  revert: () => Promise<void>;
  clearErrors: () => void;
  setErrors: (errors: Record<string, string>) => void;
  readonly isDirty: boolean;
  readonly changes: readonly FormFieldChange[];
  getPatch: <TPatch = Record<string, unknown>>(opts?: FormDiffOptions) => TPatch;
  getChanges: () => FormFieldChange[];
  isDirtyPath: (path: string) => boolean;
  rebase: { (): void; (snapshot: { value?: unknown }): void };
  rebaseOnto: (upstream: Record<string, unknown>, opts?: FormRebaseOptions) => RebaseOntoResult;
}
```

**Emits**:

- `submit(data)` — validation passed, data ready to ship. `data` has the type's `@normalize.*` applied (trimmed, case-folded) — what was validated; the form itself keeps what the user typed ([Normalized before validation](/forms/validation#normalized-before-validation)).
- `error(errors)` — validation failed; payload is `{ path, message }[]` (`TAsFormError[]`).
- `action(name, data)` — phantom `<AsAction>` button dispatched. `data` is what a submit would send — normalized, without the navigation fields the form leaves out — but not validated (an action is not a submit).
- `unsupportedAction(name, data)` — action name not declared on the form's type; same `data`.
- `change(type, path, value, data)` — granular per-field change; `type` is `TAsChangeType`: `"update"` when a field is left with a changed value (a multiselect or a union's text input too, with its whole value), `"array-add"` / `"array-remove"` for the rows of an array, `"union-switch"` for another variant.

::: info Normalized data
`submit` emits the **normalized** data (`@normalize.trim` / `.lowercase` /
`.uppercase` applied), not the form's raw value. A handler that reads the typed
value from `formData` instead of the emitted `data` gets the raw one.
`action` / `unsupported-action` emit the same normalized data, without the
navigation fields the form leaves out, and `@ui.form.validate` rules — on a
field or a container — see the normalized data live, as a submit does
([Normalized before validation](/forms/validation#normalized-before-validation)).
:::

`data` is the model value itself, not the `{ value }` container passed as `formData`, and is typed that way (`TAsFormValue<typeof formData>`). With `createAsFormDef(Product)`, a `save(product: Product)` handler binds directly: `@submit="save"`. Slots get the container as `data` (`data.value` is the model). Navigation fields the form leaves out (`@db.rel.*` without any `@ui.form.*`) are absent from the `submit` payload.

**Slots**: `form.header`, `form.before`, `form.after`, `form.error`, `form.submit`, `form.footer`, `form.loading`. Every slot receives the unified `slotProps` bag (see [`useAsForm` return](#useasform-options)); `form.error` also gets `message` / `dismiss`, `form.submit` also gets `text`. `form.error` renders while the form has a form-level error or errors no field on the page shows (`hiddenErrors`; `message` is `undefined` when there are only these — see [Where an error shows](/forms/validation#where-an-error-shows)). See [Forms — Slots & the slotProps bag](/forms/customization#slots-the-slotprops-bag).

### `AsField`

Renders a single field given a `FormFieldDef`. Use when laying out form fields manually instead of letting `AsForm` iterate.

```typescript
interface AsFieldProps {
  field: FormFieldDef;
  /** External validation error to surface on this field. */
  error?: string;
  /** Wires the array-item remove affordance when rendered inside an array. */
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  /** Index of this field within a parent array — drives the `#N` suffix on labels. */
  arrayIndex?: number;
}
```

### `AsIterator`

Iterates the fields of a `FormDef` and renders each through `AsField`. Used by `AsObject` for nested objects and exposed for advanced compositions.

```typescript
interface AsIteratorProps {
  def: FormDef;
  /** Optional dotted segment to prepend to every child field's path. */
  pathPrefix?: string;
  /** Explicit field list to render — defaults to `def.fields`. Feed a precomputed partition so each field renders once. */
  fields?: FormFieldDef[];
  /**
   * Bump the nesting level for rendered children RELATIVE to the injected
   * parent level (sugar over `provideAsNestedLevel`). For custom container
   * panes standing in for a structured field's section chrome. Setup-time /
   * non-reactive — an identity of the pane, like `pathPrefix`. See
   * [Container renderers](/forms/custom-components#level-alternation).
   */
  levels?: number;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
}
```

### `AsCollapsible`

Section chrome with a collapsible `<summary>` header plus
`actions` / `badges` / `title-extras` / `body` / `empty` slots.
`AsObject` / `AsArray` / `AsTuple` render nested structures through it.
Public so a custom `@ui.form.component` can own its own section header and
inject header-row actions. See [Collapsible Sections](/forms/collapsible-sections)
for the narrative.

```typescript
interface AsCollapsibleProps {
  /** Header heading text. */
  title?: string;
  /** Sub-text under the title. */
  description?: string;
  /** REQUIRED. Odd → section, even → island. 0, for a form that is an array itself → an island that starts open. */
  level: number;
  /** When true and not enabled, the empty state renders instead of the section. Default `false`. */
  optional?: boolean;
  /** Gates the empty state — shown when `optional && !optionalEnabled`. Default `false`. */
  optionalEnabled?: boolean;
  /**
   * Sets the value from the built-in empty state, whose "Add …" button calls it.
   * Without it, or with an `empty` slot, there is no built-in empty state.
   */
  onAdd?: () => void;
  /** Disables the "Add …" button (a disabled / read-only field). */
  locked?: boolean;
  /** Unique key registered with the sections store (expand/collapse + auto-open). */
  path: string;
  /** Renders an alert row at the top of the body, or with the empty state while the value is unset. */
  error?: string;
  /** Id of the error in the empty state; the "Add …" button refers to it. */
  errorId?: string;
  /** Open on first mount. Defaults to `false`. */
  defaultOpen?: boolean;
  /** Hides via `v-show` — stays mounted and registered. */
  hidden?: boolean;
  /** Appends a `#N` suffix to the title. */
  arrayIndex?: number;
  /**
   * Whether the wrapped section changed since the change-tracking baseline.
   * `AsObject` / `AsArray` / `AsTuple` forward their own `isDirty`. Paints
   * `data-dirty=""` on the root element and on the heading ONLY — never on
   * descendants — so a dirty section does not make every field label inside
   * it look modified.
   */
  isDirty?: boolean;
}
```

**Slots**: `title-extras`, `badges`, `actions` (all render inside `<summary>`),
`body`, `empty`.

**Expose**: `runAndFocus(fn)` / `runAndFocusNew(fn)` — open-then-focus helpers
(focus first / first-new focusable inside after toggle). Used by array/optional
add-flows; rarely needed directly.

## Tier 2 — Default field components {#tier-2-default-field-components}

Default swap targets for the `types` map. Importable both via the package root and the kebab subpath used by `AsResolver`.

```typescript
import { AsInput, AsSelect } from "@atscript/vue-form";
// or, for tree-shake-friendly single imports
import AsInput from "@atscript/vue-form/as-input";
```

Every component implements `TAsComponentProps`. The columns below list the `@ui.type` value that maps to each component in `createDefaultTypes()`.

| Component       | Default `type` keys            | Notes                                                                                                             |
| --------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `AsFieldShell`  | (all)                          | Chrome wrapper — title, description, error, hint, prefix/suffix. Used internally by every other default.          |
| `AsInput`       | `text`, `textarea`, `password` | Plain string input.                                                                                               |
| `AsNumber`      | `number`                       | Integer input with prefix/suffix, currency-aware.                                                                 |
| `AsDecimal`     | `decimal`                      | Decimal-string input with `precisionScale` enforcement.                                                           |
| `AsSelect`      | `select`                       | `<select>` element fed by `options` / value-help.                                                                 |
| `AsRadio`       | `radio`                        | Radio group.                                                                                                      |
| `AsCheckbox`    | `checkbox`                     | Boolean checkbox; tri-state for a technical optional field.                                                       |
| `AsMultiSelect` | `multiselect`, `tags`          | Multi-select combobox with chip-style selections, bound to `T[]`. `tags`: free entry — typed values become chips. |
| `AsDate`        | `date`                         | Date-only input.                                                                                                  |
| `AsDatetime`    | `datetime`                     | Date-time input.                                                                                                  |
| `AsTime`        | `time`                         | Time-of-day input.                                                                                                |
| `AsParagraph`   | `paragraph`                    | Phantom read-only field; renders `value` as text.                                                                 |
| `AsAction`      | `action`                       | Phantom button — emits `action`.                                                                                  |
| `AsObject`      | `object`                       | Iterates over a nested object's fields.                                                                           |
| `AsArray`       | `array`                        | Renders array items with add/remove affordances.                                                                  |
| `AsUnion`       | `union`                        | Variant picker + nested fields for the active branch.                                                             |
| `AsTuple`       | `tuple`                        | Positional fields, fixed length.                                                                                  |
| `AsRef`         | `ref`                          | FK input with value-help dropdown.                                                                                |

All defaults accept the full `TAsComponentProps` contract — see [Component prop & emit types](#component-prop-emit-types).

### `AsRef` slots

Two slots let another picker sit beside the combobox and commit through the
field's one pick path — `AsRefPicker` of `@atscript/vue-table` fills them with
a button and a "See all" entry that open its picker dialog.

| Slot       | Where                 |
| ---------- | --------------------- |
| `trailing` | after the input       |
| `list-end` | under the list, in it |

Both receive `TAsRefSlotProps`:

```typescript
interface TAsRefSlotProps {
  /** The text typed into the input; empty once the list closed. */
  searchText: string;
  /** The one pick path: commits `row[targetField]`, writes the fills, validates. Hand it the row picked. */
  selectItem: (row: Record<string, unknown>) => void;
  /** The scope the field's picker searches with (the filter with the form's host values). */
  scope: ValueHelpScope;
  /** The form's client factory (`<AsForm :client-factory>`), when it has one. */
  clientFactory?: ClientFactory;
  /** Closes the list and puts the value's text back into the input. */
  close: () => void;
  /** Focuses the input without opening the list (e.g. as a dialog it opened closes). */
  focus: () => void;
}
```

A read-only `AsRef` opens no list. With a text for its code —
the dictionary's label ([`@ui.dict.label`](/forms/references#a-code-with-its-text-ui-dict-label))
or a [`@ui.valueLabel`](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel)
sibling — the input shows the code with its text while the field is not focused.

### `AsFieldShell` slots

`AsFieldShell` is the chrome every other default renders inside, so overriding
one of its slots is how a custom field keeps the standard label / error /
status layout while replacing one part of it.

The shell takes the props of the field it wraps (`TAsComponentProps`, so a
custom control can pass its own with `v-bind="$props"`). Mounted on its own, it
needs neither `displayText` (optional on the shell, as the shell never reads
it) nor `statusId` (it falls back to `` `${inputId}-status` ``).
`hideOptionalClear` drops the shell's unset × from the label row (the
technical mode's) for a control that unsets the field itself: `AsRef` sets it
while its picker shows, because the input's own × clears the value.

| Slot          | Slot props                                                | Renders                                                                                                                                  |
| ------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| default       | `{ inputId, errorId, descId }`                            | The control itself, inside the input row (a lone root fills the row; with the UnoCSS preset, `flex-none` on it keeps its content width). |
| `header`      | `{ inputId, descId, optionalEnabled, isDirty, statusId }` | Replaces the default `<label>` in the header row.                                                                                        |
| `after-input` | `{ descId }`                                              | Extra content directly below the input row (e.g. a description node).                                                                    |
| `status`      | `{ isDirty, error, hint, statusId, inputId }`             | The whole footer error / hint / status area.                                                                                             |

`optionalEnabled` on `header` is `true` while the field shows its control —
always, except for an unset optional field in the technical mode, which shows
its "Not set" placeholder. The shell reads `optionalMode` for its optional
chrome: given `optional` without `optionalMode`, it renders the business chrome
(no unset ×, no placeholder).

The default `status` content renders the error/hint node (`errorId`,
`role="alert"` when it is an error) plus a visually hidden "Modified" node
carrying `statusId`, rendered only while the field is dirty. Overriding
`status` replaces that markup wholesale — put `statusId` on your own node, or
`aria-describedby` (which `AsField` points at `statusId` on exactly the same
dirty condition) will reference a missing element.

An unset optional field shows the `status` area under its "Not set" placeholder
while it has an error or is dirty; the placeholder's `aria-describedby` names
`errorId` and `statusId`. `hint` is `undefined` there, as there is no input.

## Factories

### `createDefaultTypes()`

Returns a pre-populated `TAsTypeComponents` map with every default in the table above.

```typescript
function createDefaultTypes(): TAsTypeComponents;
```

```typescript
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
types.text = MyCustomTextInput; // swap one entry
```

Set the app-wide [optional mode](/forms/validation#optional-fields) next to it, once at startup: `setDefaultOptionalMode("technical")` (re-exported from `@atscript/ui`, see [`setDefaultOptionalMode`](/api/ui#optional-fields)).

### `createAsFormDef(type, context?, opts?)`

Builds a `FormDef` from an `.as` annotated type and a fresh reactive `formData` container with `@meta.default` values applied. When `context` is provided and `@atscript/ui-fns` is installed, `@ui.form.fn.value` annotations evaluate against it during default-value resolution. `opts` is passed to [`createFormDef`](/api/ui#createformdef-type-opts) (`mode`, `versionColumn`, `metaFields`).

```typescript
function createAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  context?: Record<string, unknown>,
  opts?: CreateFormDefOptions,
): { def: FormDef; formData: { value: unknown } };
```

The types in this signature are imported from the packages that own them. `TAtscriptAnnotatedType` (any generated `.as` type, the type to give a prop or variable that holds a form schema) comes from `@atscript/typescript/utils`; that package is a peer dependency of `@atscript/vue-form`, so your app already depends on it. `FormDef` and `CreateFormDefOptions` come from `@atscript/ui`, which the [installation guide](/guide/installation) adds to your app next to this package.

```typescript
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { FormDef } from "@atscript/ui";

interface FormTab {
  schema: TAtscriptAnnotatedType; // what createAsFormDef(type) accepts
  def?: FormDef;
}
```

For a form that edits a stored row pass `{ mode: "edit" }`: server-stamped update fields become read-only. The `@db.column.version` field is left out of `def.fields[]` in every mode (a loaded value stays in the form data, so the wire payload still carries it for `$cas`). See the [Edit forms with optimistic concurrency](/tables/edit-form-occ) pattern guide.

```ts
const { def, formData } = createAsFormDef(ServiceTicket, undefined, { mode: "edit" });
```

### `formatIndexedLabelParts(label, arrayIndex)`

Splits a label into base + optional `#N` suffix for two-part rendering by `AsCollapsible` / `AsFieldShell`. Returns `undefined` when both the base and suffix are absent.

```typescript
function formatIndexedLabelParts(
  label: string | undefined,
  arrayIndex: number | undefined,
): { base: string; suffix?: string } | undefined;
```

## Composables — form / state {#composables-form-state}

### `useAsForm(options)`

Powers `<AsForm>`. Owns the data container, internal validator, external-error dismissal, action routing, change merging, descendant counts, auto-open, and all provide/inject wiring. Use this when building a custom form root.

```typescript
function useAsForm<TFormData = unknown, TFormContext = unknown>(
  options: UseAsFormOptions<TFormData, TFormContext>,
): UseAsFormReturn<TFormData, TFormContext>;
```

`UseAsFormOptions` accepts **getters** for every reactive prop so `defineProps()` accessors thread in without an extra `ref`:

```typescript
interface UseAsFormOptions<TFormData, TFormContext> {
  def: () => FormDef;
  formData?: () => TFormData | undefined;
  formContext?: () => TFormContext | undefined;
  firstValidation?: () => TFormState["firstValidation"] | undefined;
  components?: () => Record<string, Component<TAsComponentProps>> | undefined;
  /** Optional: a form root that renders its own inputs (no `<AsField>`) can leave it out. */
  types?: () => TAsTypeComponents | undefined;
  errors?: () => Record<string, string | undefined> | undefined;
  clientFactory?: () => ClientFactory | undefined;
  hideRootTitle?: () => boolean | undefined;
  /** `<AsForm optional-mode>`: `"business"` or `"technical"`; unset → the app-wide default. Read when the fields mount. */
  optionalMode?: () => TOptionalMode | undefined;
  /** Busy flag — disables submit while a round-trip is in flight (used by `AsWfForm`). A root that sets `inert` from it keeps focus with [`useAsBusyFocus`](#useasbusyfocus-root-busy). */
  loading?: () => boolean | undefined;
  emits?: {
    submit?: (data: TAsFormValue<TFormData>) => void;
    error?: (errors: TAsFormError[]) => void;
    action?: (name: string, data: TAsFormValue<TFormData>) => void;
    unsupportedAction?: (name: string, data: TAsFormValue<TFormData>) => void;
    change?: (
      type: TAsChangeType,
      path: string,
      value: unknown,
      formData: TAsFormValue<TFormData>,
    ) => void;
  };
}

/** The value inside a `{ value }` container (`value` may be optional) — what the emit callbacks receive. `any` for an `any` container. */
type TAsFormValue<TFormData> = 0 extends 1 & TFormData
  ? any
  : TFormData extends { value?: infer V }
    ? V
    : unknown;

/** One validation error of a submit (`__form` for a failing `@ui.form.validate` on the interface). */
type TAsFormError = { path: string; message: string };

/**
 * An error no field on the page shows, which the form's banner lists as `<label>: <message>`: of a
 * field hidden where it is (`@ui.form.hidden` / `@ui.form.fn.hidden`, its own or an enclosing
 * field's), or at a path without a field. `label` is the field's own label (`@ui.form.fn.label` /
 * `@meta.label`, else its name) — an array item or tuple position without one is named in context:
 * its array's label, numbered `#n`. Where the form has no such field: the label of the one above,
 * else the path.
 */
type TAsHiddenError = { path: string; label: string; message: string };

/** What a submit returns. With `firstValidation: "none"` it is always `ok: true`. */
type TAsFormSubmitResult<TFormData> =
  | { ok: true; data: TAsFormValue<TFormData> }
  | { ok: false; errors: TAsFormError[] };
```

Returns:

```typescript
interface UseAsFormReturn<TFormData, TFormContext> {
  data: ComputedRef<TFormData>;
  errors: ComputedRef<Record<string, string | undefined> | undefined>;
  formError: ComputedRef<string | undefined>;
  /**
   * The errors no field on the page shows — every source: those of hidden fields, and those at
   * a path without a field — that the banner lists below `formError`; `[]` while the banner is
   * dismissed. See [Where an error shows](/forms/validation#where-an-error-shows).
   */
  hiddenErrors: ComputedRef<TAsHiddenError[]>;
  internalErrors: Ref<Record<string, string>>;
  /**
   * The form's fields back to a new form's values, errors cleared — see [What `reset()` does](/forms/validation#what-reset-does).
   * Leaves focus where it is; `<AsForm>`'s own reset also moves focus to the first field control
   * when the reset removed or disabled the focused element.
   */
  reset: () => Promise<void>;
  /**
   * Discard unsaved edits: the form's fields back to the change-tracking baseline, errors
   * cleared — see [Discard changes](/forms/change-tracking#discard-changes-revert). Does nothing
   * without `trackChanges`. Focus as for `reset()`.
   */
  revert: () => Promise<void>;
  clearErrors: () => void;
  setErrors: (errors: Record<string, string>) => void;
  /** Validate and submit: emits `submit` / `error` and returns the outcome. */
  onSubmit: () => TAsFormSubmitResult<TFormData>;
  submitText: ComputedRef<string>;
  submitDisabled: ComputedRef<boolean>;
  /** Resolved form-level title (`@ui.form.fn.title` / `@meta.label`); may be `undefined`. */
  title: ComputedRef<string | undefined>;
  /** Resolved form-level description (`@ui.form.fn.description` / `@meta.description`). */
  description: ComputedRef<string | undefined>;
  /** Unified slot-props bag spread onto every `<AsForm>` slot via `v-bind`. */
  slotProps: ComputedRef<{
    title: string | undefined;
    description: string | undefined;
    data: TFormData;
    errors: Record<string, string | undefined> | undefined;
    formError: string | undefined;
    hiddenErrors: TAsHiddenError[];
    disabled: boolean;
    loading: boolean;
    submitText: string;
    submit: () => TAsFormSubmitResult<TFormData>;
    /**
     * Fire a declared form action as its button does: emits `action` (or
     * `unsupported-action`) with the data a submit would send — normalized,
     * not validated.
     */
    action: (name: string) => void;
    reset: () => Promise<void>;
    revert: () => Promise<void>;
    clearErrors: () => void;
    setErrors: (errors: Record<string, string>) => void;
    dismissError: (path: string) => void;
    dismissFormError: () => void;
    formContext: TFormContext | undefined;
    /** Change tracking (`trackChanges`); without it: `false`, `[]`, `{}`, `[]`, `() => false`. */
    isDirty: boolean;
    changes: readonly FormFieldChange[];
    getPatch: <TPatch = Record<string, unknown>>(opts?: FormDiffOptions) => TPatch;
    getChanges: () => FormFieldChange[];
    isDirtyPath: (path: string) => boolean;
    /**
     * The text a field's value shows as — `useAsData().displayText(field, value, options?)`:
     * the field's `@ui.valueLabel` sibling read from the form's data.
     */
    displayText: UseAsDataReturn["displayText"];
  }>;
  invokeAction: (name: string) => void;
  dismissError: (path: string) => void;
  dismissFormError: () => void;
  formContext: ComputedRef<TFormContext | undefined>;
  handleChange: (type: TAsChangeType, path: string, value: unknown) => void;
  /**
   * Bind as `:key` on the root `<AsField>` of a custom form root (and on the
   * grid of `@ui.form.pushDown` fields, if it renders one). Bumped by
   * every `reset()` and `revert()`, by a `def` of another form (not of the
   * same form read again, unless it comes with other data), and — with `trackChanges` — by a
   * `rebaseOnto()` that lands a different union variant, so the fields mount afresh.
   */
  remountKey: Ref<number>;
}
```

### `useAsState(options)`

Lower-level state plumbing: validators, error maps, first-validation strategy, freshness tracking. `useAsForm` builds on top of this.

```typescript
function useAsState<TFormData, TFormContext>(options: {
  formData: ComputedRef<TFormData>;
  formContext: ComputedRef<TFormContext | undefined>;
  firstValidation: ComputedRef<TFormState["firstValidation"] | undefined>;
  submitValidator?: TFormSubmitValidator; // () => Record<path, message>, empty = passed
  /** The factory `formState.displayText` reads dictionary texts with. Default: the nearest `<AsForm :client-factory>`'s, else the app-wide one. */
  clientFactory?: ClientFactory;
}): UseAsStateReturn;
```

The `formState` it provides carries `displayText` — see
[`TFormState`](#tformstate-tformrule-tformfieldcallbacks-tformfieldregistration).
Without `clientFactory` it reads dictionaries with the factory the form's
pickers use — the nearest `<AsForm :client-factory>`'s — else the app-wide one.

Its `submit()` runs `submitValidator` — the form's validator, which judges the
fields `<AsField>` renders — then the rules of every other registered field (a
control's own [`useAsField`](#useasfield-opts) rules), and refuses when any
fails; a path keeps its first error. Without `submitValidator` it runs every
registered field's rules. It returns `true` or the `{ path, message }[]` list.
The rules a control registers under a hidden field never run (see [`useAsField`](#useasfield-opts)).

Its `reset()` runs each registered field's `resetValue` (only where one was passed to `useAsField`), then clears the error state; it does not write field values. The form data's reset to a new form's values is `useAsForm`'s `reset()`; a custom root built on `useAsState` alone resets its data itself.

### `useAsExternalErrors(options)`

Reactive merge + per-path dismissal for server-supplied errors. `useAsForm` mounts this internally; pull it directly when consuming `<AsForm>` from a wrapper that owns its own error state.

```typescript
function useAsExternalErrors(options: UseAsExternalErrorsOptions): UseAsExternalErrorsReturn;

interface UseAsExternalErrorsOptions {
  source: () => Record<string, string | undefined> | undefined;
}

interface UseAsExternalErrorsReturn {
  effective: ComputedRef<Record<string, string | undefined> | undefined>;
  formError: ComputedRef<string | undefined>;
  dismissAt: (path: string) => void;
  dismissForm: () => void;
}
```

## Composables — change tracking {#composables-change-tracking}

### `useAsFormPatch()`

Injects the change-tracking handle from any descendant of an `<AsForm track-changes>` — e.g. a Save button living in a toolbar or dialog rather than a form slot. **Throws a clear error** when called outside a form, or inside a form that did not enable `track-changes`, rather than silently reporting "not dirty". Requires `track-changes` on the form; see [Change tracking](/forms/change-tracking).

```typescript
function useAsFormPatch(): AsFormPatchHandle;
```

The returned `AsFormPatchHandle` is the same surface spread onto every `<AsForm>` slot and `defineExpose`d on the instance:

```typescript
interface AsFormPatchHandle {
  /** Reactive dirtiness — `true` when current data differs from the baseline (revert-aware). */
  isDirty: ComputedRef<boolean>;
  /** Reactive per-field change list (revert-aware). `before` / `after` hold live references. */
  changes: ComputedRef<FormFieldChange[]>;
  /**
   * Builds the `@atscript/db` patch on demand against the baseline. Safe at submit
   * time (snapshots a frozen, proxy-free copy). `{}` when nothing changed; carries
   * `$cas` when the form has a `@db.column.version` column and `opts.cas` is on.
   */
  getPatch: <TPatch = Record<string, unknown>>(opts?: FormDiffOptions) => TPatch;
  /** Builds the per-field change list on demand (same data as `changes`). */
  getChanges: () => FormFieldChange[];
  /**
   * Per-field dirty predicate over the reactive change list — `true` when the
   * field at dot-path `path` differs from the baseline (recomputes live). `() => false`
   * when tracking is off. See [Change tracking — per-field dirty](/forms/change-tracking#marking-changed-fields-per-field-dirty).
   */
  isDirtyPath: (path: string) => boolean;
  /**
   * Re-baseline after a successful save, without a remount. With `snapshot` — a copy of
   * the WRAPPED container made when the save began, `deepClone(formData)` — what the user
   * typed since stays an edit. Without it the current data is the baseline: for a save
   * during which nothing can be typed (an event, as from `@click="rebase"`, counts as no
   * argument). Any other argument does the same and is reported in development.
   * See [Change tracking — after a successful save](/forms/change-tracking#after-a-successful-save-rebase).
   */
  rebase: { (): void; (snapshot: { value?: unknown }): void };
  /**
   * 3-way rebase onto a fresh upstream snapshot: sets the baseline to `upstream`
   * and rewrites the live form to `upstream` + the local diff reapplied on top
   * (untouched fields adopt upstream, local edits survive). `upstream` is the
   * WRAPPED `{ value }` container; a bare row changes nothing and is reported in
   * development. `opts.conflict` resolves both-sides edits
   * (`'ours'` default keeps local, `'theirs'` takes upstream). No-op returning an
   * empty result when tracking is inactive. See [Change tracking — `rebaseOnto()`](/forms/change-tracking#folding-in-fresh-server-data-rebaseonto).
   */
  rebaseOnto: (upstream: Record<string, unknown>, opts?: FormRebaseOptions) => RebaseOntoResult;
}
```

**Baseline lifecycle.** The baseline is captured as soon as the wrapped container holds real data, and re-captured automatically whenever the container's `value` is replaced by identity **while the form is clean**. That is the fetch-then-fill assignment `formData.value = row` on a form seeded with `createAsFormDef()` defaults: the form mounts straight away, no `v-if` gate, and it is not born dirty against those defaults. A swap on a **dirty** form keeps the old baseline — dropping unsaved edits is never implicit — so move it yourself with `rebase()` (discard the edits) or `rebaseOnto()` (keep them on top of the new row). See [Change tracking — filling the container after mount](/forms/change-tracking#filling-the-container-after-mount).

### `RebaseOntoResult`

Return value of `AsFormPatchHandle.rebaseOnto()`. Aliases the `@atscript/ui` rebase shape minus `next` (which is written into the live container rather than returned).

```typescript
interface RebaseOntoResult {
  /** Paths changed on BOTH sides to different values, plus ancestor-clear paths. */
  conflicts: string[];
  /** Local edits that survive on top of the new (upstream) baseline — same data `getChanges()` returns after the rebase. */
  reapplied: FormFieldChange[];
}
```

`FormRebaseOptions` (`{ conflict?: 'ours' | 'theirs' }`) is re-exported from `@atscript/ui` — see [@atscript/ui — Form diff engine](/api/ui#form-diff-engine).

## Composables — field & structure {#composables-field-structure}

### `useAsField(opts)`

Field-level state machine — model wrapper, validator pipeline, error resolution, blur tracking, and registration with the parent form. Call from a custom field that owns its own commit path instead of routing through `AsField`.

```typescript
interface UseAsFieldOptions<TValue, TFormData, TContext> {
  getValue: () => TValue;
  setValue: (v: TValue) => void;
  rules?: TFormRule<TValue, TFormData, TContext>[];
  path: () => string;
  /**
   * Written on form reset, after the form has reset its fields to a new form's
   * values, by fields of the reset form only; never by `revert()`. Leave it out
   * when the value lives in the form data; pass it (`undefined` included) when
   * `getValue` / `setValue` reach state outside the form data.
   */
  resetValue?: TValue;
}

interface UseAsFieldReturn<TValue> {
  model: WritableComputedRef<TValue>;
  error: ComputedRef<string | undefined>;
  onBlur: () => void;
  /**
   * Reactive "changed-since-baseline" flag for THIS field — `true` when the form
   * has `track-changes` on AND the field at `opts.path()` differs from the
   * baseline. Always `false` when tracking is off (never throws). Bind it to mark
   * the field visually. See [Change tracking — per-field dirty](/forms/change-tracking#marking-changed-fields-per-field-dirty).
   */
  isDirty: ComputedRef<boolean>;
}

function useAsField<TValue, TFormData, TContext>(
  opts: UseAsFieldOptions<TValue, TFormData, TContext>,
): UseAsFieldReturn<TValue>;
```

`rules` run live (per `firstValidation`) and at submit — a failing rule refuses
it ([`useAsState`](#useasstate-options)'s `submit()`). Never while the field is
hidden — by its own `@ui.form.hidden` / `@ui.form.fn.hidden` or an enclosing
field's: `<AsField>` tells the controls it renders, so a control of your own
needs nothing for it; shown again, the rules run again. The form's validator
still judges a hidden field's value, at submit and live, and the form's banner
lists its errors ([Errors of hidden fields](/forms/validation#errors-of-hidden-fields)).

### `useAsArray(field, locked?)`

Powers `AsArray`. Manages stable item keys, add/remove respecting `@expect.minLength` / `@expect.maxLength`, and union-item variant resolution. A locked array — disabled or read-only, by its own flag or an enclosing object's, array's, tuple's or union's — has `canAdd` / `canRemove` `false`, and `addItem` / `removeItem` / `clear` do nothing. The lock comes from the form by default; `locked` overrides it.

```typescript
function useAsArray(field: FormArrayFieldDef, locked?: ComputedRef<boolean>): UseAsArrayReturn;

interface UseAsArrayReturn {
  arrayValue: ComputedRef<unknown[]>;
  itemKeys: string[];
  isUnion: boolean;
  unionVariants: FormUnionVariant[];
  isOptional: boolean;
  isEmpty: ComputedRef<boolean>;
  getItemField: (index: number, name?: string) => FormFieldDef;
  addItem: (variantIndex?: number) => void;
  removeItem: (index: number) => void;
  clear: () => void;
  canAdd: ComputedRef<boolean>;
  canRemove: ComputedRef<boolean>;
  /** `@ui.array.add.label`, in the language of the app: the text of your add button. */
  addLabel: ComputedRef<string | undefined>;
  /** `@ui.array.remove.label`, in the language of the app: the name of an item's remove button. */
  removeLabel: ComputedRef<string | undefined>;
}
```

### `useAsTuple(field)`

Powers `AsTuple`. Fixed-length positional fields; auto-fills missing positions on mount unless the tuple is optional. A locked tuple — disabled or read-only, by its own flag or an enclosing field's, the lock `useAsArray` reads — is neither filled (on mount either) nor cleared: `fillMissing` / `clear` do nothing; a required one is filled when its lock lifts.

```typescript
function useAsTuple(field: FormTupleFieldDef): UseAsTupleReturn;

interface UseAsTupleReturn {
  itemFields: FormFieldDef[];
  positionLabeled: boolean[];
  isOptional: boolean;
  isEmpty: ComputedRef<boolean>;
  clear: () => void;
  fillMissing: () => void;
}
```

### `useAsUnion(props)`

Powers `AsUnion`. `localUnionIndex` is the variant the data has, also of data that arrives later or is replaced, until `changeVariant` picks another one. It stashes per-variant data so toggling back restores prior input. Pass the component's resolved `TAsComponentProps` (`AsUnion` reads `props.field` + `props.model`). A locked union — disabled or read-only, its own or an enclosing field's — keeps its variant: `changeVariant` does nothing.

```typescript
function useAsUnion(props: TAsComponentProps): UseAsUnionReturn;

interface UseAsUnionReturn {
  unionField: ComputedRef<FormUnionFieldDef | undefined>;
  hasMultipleVariants: ComputedRef<boolean>;
  localUnionIndex: Ref<number>;
  innerField: ComputedRef<FormFieldDef | undefined>;
  changeVariant: (newIndex: number) => void;
  optionalEnabled: ComputedRef<boolean>;
}
```

### `useAsUnionVariant()`

Reads the current union context (`TAsUnionContext`) injected by the closest `AsUnion`. Returns `undefined` outside a union.

```typescript
function useAsUnionVariant(): TAsUnionContext | undefined;
```

## Composables — custom container renderers {#composables-custom-container-renderers}

Primitives for a custom `@ui.form.component` that **replaces a structured
(object) field's chrome** — a tabbed shell, side-nav, or wizard — and
re-renders the object's children itself. See [Container renderers](/forms/custom-components#container-renderers)
for the narrative and a worked example.

### `useAsLevel()`

Reactive read-only access to the structured-field nesting level at the current
point in the `<AsForm>` tree. `-1` outside any structured field; the root
structured field renders at `0`, its structured children at `1`, and so on.
Drives the section/island alternation (odd → section, even → island).

```typescript
function useAsLevel(): ComputedRef<number>;
```

### `provideAsNestedLevel(levels?)`

Bump the structured-field nesting level for the current Vue subtree,
**relative** to the injected parent level. Call it in a container renderer that
stands in for a structural section and mounts the children directly, so those
children resume the stock section/island alternation instead of landing a level
too shallow. `levels` is the number of section slots your chrome absorbs
(default `1`). Because the bump is relative, the same renderer stays correct at
any depth. `AsIterator`'s [`levels` prop](#asiterator) is sugar over this.

```typescript
function provideAsNestedLevel(levels?: number): void; // default 1
```

### `useAsFieldScope()`

Child-field scope building + annotation resolution for a container renderer,
without mounting `<AsField>` per child. Returns plain (non-reactive) functions —
wrap calls in your own `computed` to inherit reactivity over form data.

```typescript
interface TResolveFieldPropOptions<T> extends TResolveOptions<T> {
  /** Layer the field's evaluated `entry` into the fn scope (display-style fns). */
  withEntry?: boolean;
}

interface UseAsFieldScopeReturn {
  /** Absolute dotted path of a child field (current prefix + `field.path`). */
  absolutePath: (field: FormFieldDef) => string;
  /**
   * Fn scope `{ v, data, context }` with `v` at the child's absolute path; `withEntry` layers
   * the evaluated field `entry` on top — the one `<AsField>` builds.
   */
  scopeFor: (field: FormFieldDef, opts?: { withEntry?: boolean }) => TFnScope;
  /**
   * Resolve a `fnKey`/`staticKey` annotation pair, presence-gated like AsField:
   * neither key present → `undefined` (no reactive read); only the static key →
   * resolved against a shared inert scope; the fn key present → resolved against
   * the full reactive scope. Resolving the `fn` key needs `installDynamicResolver()`
   * from `@atscript/ui-fns`.
   */
  resolveProp: <T>(
    field: FormFieldDef,
    fnKey?: string,
    staticKey?: string,
    opts?: TResolveFieldPropOptions<T>,
  ) => T | undefined;
}

function useAsFieldScope(): UseAsFieldScopeReturn;
```

`TResolveOptions` and `TFnScope` come from `@atscript/ui` and `@atscript/ui-fns`
respectively.

### `useAsOptionalField(field)`

Enable / clear an optional structured child — the same behavior `AsField` wires
onto its optional toggle, usable from your own chrome. Inside a disabled or
read-only structured field (an enclosing object's, array's, tuple's or union's
lock, the one `useAsArray` reads) `toggle` does nothing, and so does the
`onToggleOptional` prop `AsField` hands a control.

```typescript
interface UseAsOptionalFieldReturn {
  /** Whether the field is declared optional in its atscript type. */
  optional: boolean;
  /** Whether the optional field currently holds a value (`!= null`). */
  enabled: ComputedRef<boolean>;
  /** `true` → initialize with annotated defaults; `false` → clear to `undefined`. Emits the blur-committed `update` change. A no-op inside a locked field. */
  toggle: (enabled: boolean) => void;
}

function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn;
```

### `useAsVisibleFields(fields)`

Partition a field list down to the currently visible fields with AsField's exact
hidden semantics: static `@ui.form.hidden` hides unconditionally; dynamic
`@ui.form.fn.hidden` resolves against the field's live fn scope. Subscribes to
form data only when some field actually carries a `fn.hidden` key. `fields` is a
`MaybeRefOrGetter` — pass a getter to stay reactive. `fn.hidden` resolution
requires `installDynamicResolver()` from `@atscript/ui-fns`. A field left out
this way loses no error: the form's banner lists the errors of hidden fields,
rendered or not (see
[Errors of hidden fields](/forms/validation#errors-of-hidden-fields)).

```typescript
function useAsVisibleFields(
  fields: MaybeRefOrGetter<FormFieldDef[] | undefined>,
): ComputedRef<FormFieldDef[]>;
```

## Composables — value help / dropdown {#composables-value-help-dropdown}

### `useAsValueHelp(options)`

Lazily resolves a `ValueHelpInfo` descriptor on mount, then exposes a debounced search API for FK pickers. Reads the active `ClientFactory` from the nearest `<AsForm :client-factory>` (or the global default) automatically.

```typescript
interface UseAsValueHelpOptions {
  /** Resolved value-help descriptor (read from `props.valueHelp`). */
  info: ValueHelpInfo;
  /** The model whose `.value` the picker writes to on select. */
  model: { value: unknown };
  /** Called after a selection commits so AsField can run blur-time validation. */
  onBlur: () => void;
  /** Whether the list is open: a changed host value searches again at once while it is, else on the next open. Left out: at once. */
  open?: Ref<boolean>;
  /** Rows per search. Default 20. */
  limit?: number;
  /** While `true` (a read-only field) no rows are asked; with `open`, the first open searches. */
  readonly?: () => boolean;
  /** While `true` nothing is asked, `/meta` included; the reads start once shown. Default: whether the enclosing `AsField` is hidden. */
  hidden?: () => boolean;
}

interface UseAsValueHelpReturn {
  resolved: ShallowRef<ResolvedValueHelp | null>;
  status: Ref<"loading" | "ready" | "error">;
  searchText: Ref<string>;
  results: ShallowRef<Record<string, unknown>[]>;
  searching: Ref<boolean>;
  kickoff: () => Promise<void>;
  /** The one pick path: commits `item[info.targetField]`, writes the binding's fills and calls `onBlur`. */
  selectItem: (item: Record<string, unknown>) => void;
  /**
   * Set the model to `value` (`undefined` — unset — when omitted) and empty the search text. It also clears
   * (to `null` on an edit form, else `undefined`) each field the last pick filled while it still holds what the pick wrote — never one the
   * binding reads as a host value.
   */
  clear: (value?: unknown) => void;
  /** Commit `value` without a row (no fills); what the last pick filled is cleared as by `clear`. */
  commitValue: (value: unknown) => void;
  /** The binding's scope with the form's host values (`valueHelpScope`). */
  scope: ComputedRef<ValueHelpScope>;
}

function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn;
```

The picker searches with `scope.value.filter` and passes `info` to
`ValueHelpClient.search`, so every read selects the binding's columns and fill
targets. A custom picker built on it commits through `selectItem(row)` to get
the fills; writing the model directly skips them. Fills are written with
`useAsData().setSibling`: each one is a committed edit.

A dropdown over the dictionary (`@ui.form.type 'select'` on a bound field)
searches with `limit: VALUE_HELP_OPTIONS_CAP + 1` and lists `results` with
[`valueHelpDropdown`](/api/ui#valuehelpdropdown-rows-resolved-info-listsdictionary-holder);
`undefined` means the list is too long and the field keeps its picker.

### `useAsDropdown(containerRef)`

Click-outside-aware dropdown state. The listener is lazy — attached only while open.

```typescript
function useAsDropdown(containerRef: Ref<HTMLElement | null>): {
  isOpen: Ref<boolean>;
  toggle: () => void;
  close: () => void;
  /** Run the callback and close immediately — convenience for option-click handlers. */
  select: (callback: () => void) => void;
};
```

## Composables — choreography {#composables-choreography}

### `useAsOptionalAddFlow(options)`

Implements the "Add" affordance for an optional object, array, tuple or union field (they keep it in every [optional mode](/forms/validation#optional-fields)). When the user clicks "Add", the value is set to its default; when they clear it, the field is set to `undefined`.

```typescript
function useAsOptionalAddFlow(options: UseAsOptionalAddFlowOptions): UseAsOptionalAddFlowReturn;
```

### `useAsTriStateCheckbox(options)`

Three-state checkbox (`true` / `false` / `undefined`) with keyboard support — what `AsCheckbox` renders for a technical optional field. For a business one, pass `modelValue: () => model.value ?? false`: unset reads unchecked, never indeterminate.

```typescript
function useAsTriStateCheckbox(options: UseAsTriStateCheckboxOptions): UseAsTriStateCheckboxReturn;
```

### `useAsBusyFocus(root, busy)`

Applies [`<AsForm>`'s `loading` focus rule](/forms/customization#hide-props) to `root` while `busy()` makes it `inert` or disables its controls. Call it in a component's setup — for a [custom form root](/forms/own-ui) that sets `inert` itself, or around a keyed `<AsForm>` whose steps change ([custom workflow shell](/workflows/client#usewfform-composable)).

```typescript
function useAsBusyFocus(
  root: () => HTMLElement | null | undefined,
  busy: () => boolean | undefined,
): void;
```

### `useAsFocusFirstAfter()` / `focusFirstAfter(...)` / `focusNewFocusableAfter(...)`

Focus utilities for "after-toggle" flows (switching an optional field on — a technical scalar or an optional object, array, tuple or union — adding a row): run an action, wait for the DOM to update, then move focus into a region. They focus inputs, selects and textareas only — not checkboxes, radio buttons or buttons, which the user reaches with Tab. The Enter or Space that started the action does nothing more while it stays down: its repeats would submit the form from the new input, or type into it.

```typescript
/** Run `action`, wait `ticks` (default 1) `nextTick`s, focus the first input in `scope()`. */
function focusFirstAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/**
 * Same, but focus the first input that was not in `scope()` before the action
 * (the just-added row's first input); the first input when the region was not
 * rendered before.
 */
function focusNewFocusableAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** Both helpers scoped to a template ref: bind `rootRef` as the `ref` of the region. */
function useAsFocusFirstAfter(onToggleOptional?: (enabled: boolean) => void): {
  rootRef: Ref<HTMLElement | null>;
  runAndFocus: (action: () => void, ticks?: number) => void;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
  /** `runAndFocus(() => onToggleOptional?.(true))` — switch the optional field on and focus it. */
  enableOptional: () => void;
};
```

### `focusFirstField(dialog)` / `rememberFocus(opener?)` {#focusfirstfield}

```typescript
/** Focuses the first field the user can edit, without opening its list, else the submit button. */
function focusFirstField(dialog: HTMLElement | null | undefined): void;
/** Remembers what has the focus; the function it returns gives it back. */
function rememberFocus(opener?: Element | null): () => void;
```

For a dialog or a sheet of your own around a form, as the action form of the table does it: [A dialog of your own](/forms/own-ui#a-dialog-of-your-own).

- `focusFirstField` waits for a picker that is loading, and passes over hidden, disabled and read-only fields. It moves the focus only while the dialog itself, or nothing, has it: a user who has gone to a button already stays there.
- `rememberFocus` goes back to `opener`, by default to what has the focus at the call. For an entry of a menu, which is gone by then, it goes to the menu's button. An opener that has left the page is left out.

## Composables — date / number / decimal {#composables-date-number-decimal}

### `useAsDate(options)`

Handles ISO ↔ display conversion for `<AsDate>` / `<AsDatetime>` / `<AsTime>`. A picked date is committed in the field's storage shape: text for a `string`-stored date (a `T | null` of one too), in its stored type's format — the ISO instant (`toISOString()`, e.g. `2026-12-04T08:30:00.000Z`) for a `string.isoDate`, `YYYY-MM-DD` for a `string.date`, whatever the input, the input's own text for other strings — epoch-ms otherwise. Pass `prop: field.prop` so an unset `string.date` field gets text too; without `prop`, the value the field holds decides.

```typescript
function useAsDate(options: UseAsDateOptions): UseAsDateReturn;
```

### `useAsNumber(options)`

Number input model for a single input: the locale's `decimalSeparator` and `thousandsSeparator`, the value to show (`displayValue`) and `setFromInput(text)`. Commits a `number`, or `null` for an empty input. A `decimal` field keeps a text: take [`useAsDecimalInput`](#useasdecimalinput-options) for it.

```typescript
function useAsNumber(options: UseAsNumberOptions): UseAsNumberReturn;
```

### `useAsDecimal(options)`

Decimal-string input model — enforces `precisionScale`, currency formatting, locale separators. Stores as string, never bounces through float. Shows and edits at `scale` widened to the digits the stored value holds, up to `storageScale` when one is set — a stored digit is never cut on display or edit. A `scale` that shrinks while the model stays (a switch to a currency with fewer digits) re-rounds the model to it; a model arriving with the new `scale` in one update (a load) is kept.

```typescript
function useAsDecimal(options: UseAsDecimalOptions): UseAsDecimalReturn;
```

### `useAsDecimalInput(options)`

A decimal in one input. Returns what `useAsDecimal` does, and `inputProps` to bind:

```vue
<script setup lang="ts">
import { useAsDecimalInput, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<string | null | undefined>>();

const { inputProps } = useAsDecimalInput({
  modelValue: () => props.model.value,
  scale: () => props.scale,
  storageScale: () => props.precisionScale,
  readonly: () => props.readonly,
  onCommit: (value) => (props.model.value = value as string | null),
  onBlur: () => props.onBlur(),
});
</script>

<template>
  <input type="text" inputmode="decimal" :readonly="readonly" v-bind="inputProps" />
</template>
```

- The text stays as typed (`12.` on the way to `12.5`) until the focus leaves; then it is written as the locale does, `1,234.50`.
- Digits past `scale` are left out. The arrow keys step the value by 1, unless `readonly()`.
- `prefix()` and `suffix()` are the field's own: a pasted text may carry them.

```typescript
function useAsDecimalInput(options: UseAsDecimalInputOptions): UseAsDecimalInputReturn;
```

### `useAsDualInput(options)`

Powers the merged-shell `AsDecimal` layout — two visual inputs (integer and fraction) sharing a single model. It reads what the inputs' `input` events insert, so a soft keyboard, a paste and an input method edit it as a hardware keyboard does. With two inputs a typed `.` or `,` starts the decimals in every locale; a text inserted at once is read whole, with `thousandsSeparator()` as the grouping and without the field's own `prefix()` / `suffix()`, and one that is no number is refused. At scale 0 the one input holds the whole text, typed or pasted, read the same way (`1,234` is 1234 in en-US). `readonly()` keeps every key, paste and input from changing the value.

```typescript
function useAsDualInput(options: UseAsDualInputOptions): UseAsDualInputReturn;
```

### `selectOnFocus(event)` {#selectonfocus}

```typescript
function selectOnFocus(event: { readonly target: EventTarget | null }): void;
```

For the `focus` event of an input whose value is replaced more often than edited, as the built-in number inputs do it: `<input @focus="selectOnFocus" />`. The whole text is selected, and the first click into the input leaves it selected, however the focus came. After any key, a drag over a part of the text or that first click, a click places the cursor as usual. The next focus starts again.

## Composables — context / utility {#composables-context-utility}

### `useAsLocale()` / `provideAsLocale(getter)`

Provide / inject the app's BCP-47 locale: it drives the date and decimal composables and the language of the built-in texts of every `@atscript/vue-*` component. The getter shape lets reactive sources flow through without an extra `computed()` at the call site. `translate` (optional) words the built-in texts first — lookup order in [Language & Translations](/guide/i18n#provideaslocale-getter-translate). One per app — SSR-safe. The app's tables, value help and action forms ask `/meta` in this locale and merge the texts it serves, and client-side validation messages are worded in it ([Tables, value help and action forms](/guide/i18n#tables-value-help-and-action-forms)).

```typescript
function provideAsLocale(getter: () => string | undefined, translate?: UiTranslate): void;

interface UseAsLocaleReturn {
  /** Resolved locale; `undefined` when no provider is mounted. */
  locale: ComputedRef<string | undefined>;
  /** A built-in UI text in the app's locale: `t("UI_CANCEL")`, `t("UI_FORM_ADD", { item })`. */
  t: UiT;
}

function useAsLocale(): UseAsLocaleReturn;
```

Both are also exported from `@atscript/vue-form/locale`, a subpath that does not reach the form components.

### `useValueHelpTexts(clientFactory?)`

The dictionary texts of codes for a Vue root of your own — a form's and a
table's state wire it already. `text(field, value)` is
[`valueHelpText`](/api/ui#value-help-texts) for a field or column bound by
`valueHelpInfo` (`undefined` for an unbound one), in the app's UI locale
through `clientFactory`, re-run by a render or computed when texts arrive or
are dropped — what the form's `displayText` and the table's `valueText` read;
`opts.peek` reads only a text already known, no lookup (a value still being
typed); `load` awaits the texts of many codes.
Call in `setup`. Also exported from `@atscript/vue-form/locale`.

```typescript
function useValueHelpTexts(clientFactory?: ClientFactory): {
  text: (
    field: { valueHelpInfo?: ValueHelpInfo },
    value: unknown,
    opts?: { peek?: boolean },
  ) => ValueText | undefined;
  load: (info: ValueHelpInfo, values: Iterable<unknown>) => Promise<void>;
};
```

### `useAsModelTexts()`

The translator for the model's own texts (labels, hints, option labels, …) of the form the caller renders in: the app's `t` — the source text is the key, as on the server — or `undefined` when the form's schema was served translated. A getter: call it where the text is read, so a locale switch re-renders. Pass the result to `userText` / `fieldText` from `@atscript/ui`; outside a form it returns the app's `t`.

```typescript
function useAsModelTexts(): () => UserTextT | undefined;
```

```vue
<script setup lang="ts">
import { fieldText, META_LABEL } from "@atscript/ui";
import { useAsModelTexts } from "@atscript/vue-form";

const modelT = useAsModelTexts();
// in a render or a computed: fieldText(props.field.prop, META_LABEL, modelT())
</script>
```

### `variantLabel(variant, t, text?)`

A union variant's label in the app's language, for a custom union component: a generated type name (`labelCode`, "1. String") is worded with `t` (`useAsLocale().t`), a declared `@meta.label` (`labelText`) is translated with `text` (`useAsModelTexts()()`).

```typescript
function variantLabel(variant: FormUnionVariant, t: UiT, text?: UserTextT): string;
```

### `getAsServedTexts(ssrContext)` / `provideAsServedTexts(app, served)`

Server rendering: hand the texts the server served during the render (`/meta` `$i18n`, merged into the request's `provideAsLocale` texts) to the browser app, so it hydrates with the same words instead of English until its own requests return. Recipe: [Server rendering](/guide/i18n#server-rendering).

```typescript
/** Texts per locale (`""` = no locale) — plain JSON. */
type AsServedTexts = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Server: after `await renderToString(app, ssrContext)`; `undefined` when nothing was served. */
function getAsServedTexts(ssrContext: object): AsServedTexts | undefined;

/** Browser: before `app.mount()`; `provideAsLocale` starts with these texts. */
function provideAsServedTexts(app: App, served: AsServedTexts | undefined): void;
```

Only an app's own texts (`provideAsLocale`) are collected, never the process-wide ones. What hydrates cleanly: [Server rendering](/guide/i18n#server-rendering). Both are also exported from `@atscript/vue-form/locale`.

### `useAsPath()` / `useAsTypeMap()` / `useAsData()`

Context wrappers. Useful in deeply nested custom components that need the current field path, the form's `:types` map, or reactive access to form data — including writing other fields (`setSibling` / `setValueAt`).

```typescript
function useAsPath(): UseAsPathReturn; // { path: ComputedRef<string> }
function useAsTypeMap(): UseAsTypeMapReturn; // { types: ComputedRef<TAsTypeComponents> }

interface UseAsDataReturn {
  /** Domain data — the unwrapped inner value of the form's `{ value }` container. */
  rootData: ComputedRef<unknown>;
  /** Read the value at an absolute dotted path inside the form. */
  getValueAt: (path: string) => ComputedRef<unknown>;
  /** Read a sibling field relative to the current `useAsPath()` prefix. */
  siblingValue: <T = unknown>(name: string) => ComputedRef<T | undefined>;
  /** Write the value at an absolute dotted path (missing parents are created). */
  setValueAt: (path: string, value: unknown) => void;
  /** Write a sibling field relative to the current `useAsPath()` prefix. */
  setSibling: (name: string, value: unknown) => void;
  /**
   * The text `value` of `field` shows as, as a read-only field shows it (`TFormState.displayText`), with the
   * field's `@ui.valueLabel` sibling read next to it and `options` — the field's own. `""` outside a form.
   * Reactive.
   */
  displayText: (
    field: Pick<FormFieldDef, "path" | "prop" | "valueHelpInfo">,
    value: unknown,
    options?: readonly TFormEntryOptions[],
  ) => string;
  /**
   * The form's optional mode (`<AsForm optional-mode>`; `undefined`: the app-wide default) —
   * `undefined` outside a form.
   */
  optionalMode: ComputedRef<TOptionalMode | undefined>;
  /** Whether the form edits a stored record (`FormDef.edit`) — `false` outside a form. */
  edit: ComputedRef<boolean>;
}

function useAsData(): UseAsDataReturn;
```

`optionalMode` and `edit` are what a field you render without `AsField` needs
for its optional mode, its emptied value and its required marker:

```ts
const { optionalMode, edit } = useAsData();
const required = computed(() =>
  isFieldRequired(field, {
    mode: resolveOptionalMode(field, optionalMode.value),
    edit: edit.value,
  }),
);
```

`displayText` gives the words of any value of a field — say, a form slot
listing the codes of an array field with their dictionary texts. Call it where
the text shows: a dictionary is read only then.

```vue
<script setup lang="ts">
import { computed } from "vue";
import { useAsData, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps>();
const data = useAsData();
// `Berlin (BER)` once the dictionary text arrives, `BER` until then
const shown = computed(() => data.displayText(props.field!, props.model.value));
</script>
```

A control rendered by `AsField` gets the same text for its own value as the
[`displayText`](#tascomponentprops-v) prop; the `<AsForm>` slot props' and
`useAsForm`'s `displayText` are this one too (the sibling read from the form's
data).

A write is a committed edit: change tracking records it, the written field re-validates like one the user changed, and `AsForm` emits `change` with type `"update"`. Missing containers are created — an array where the next path segment is an index, else an object (an empty form root too). Outside a form the readers return `undefined` and the writers do nothing. See [Writing other fields](/forms/custom-components#useasdata).

### `useAsErrorDismiss()`

Returns the dismissal callback bound by the closest `AsForm`. Lets a custom error-banner component dismiss its own path without bubbling through props.

```typescript
function useAsErrorDismiss(): AsErrorDismiss; // (path: string) => void
```

### `useAsNestedSectionsStore()` / `provideAsNestedSectionsStore()`

Shared collapsible-section store used by `AsObject`. Provide your own when wiring "Expand all" / "Collapse all" controls outside `AsForm`.

```typescript
interface AsNestedSectionsStore {
  /** Paths of the open sections. */
  open: Ref<Set<string>>;
  register: (path: string) => void;
  unregister: (path: string) => void;
  isOpen: (path: string) => boolean;
  setOpen: (path: string, open: boolean) => void;
  toggle: (path: string) => void;
  /** Every registered section. */
  expandAll: () => void;
  collapseAll: () => void;
  allOpen: () => boolean;
}

function provideAsNestedSectionsStore(options?: {
  /** A section starts open when it appears, also one that appears later. Default `false`. */
  defaultOpen?: MaybeRefOrGetter<boolean | undefined>;
}): AsNestedSectionsStore;
function useAsNestedSectionsStore(): AsNestedSectionsStore | undefined;
```

### `useAsDescendantErrorCounts()`

Injects the same `Map<absolutePath, errorCount>` `AsObject` reads for its collapsed-section error badges — keyed by every dotted-path prefix that has at least one error at or below it. Read it from a custom section renderer (tabbed shell, side-nav) to badge your own chrome or jump to the first errored section. Returns `undefined` when no `AsForm` is in scope.

```typescript
function useAsDescendantErrorCounts(): ComputedRef<Map<string, number>> | undefined;
```

## Component prop & emit types

### `TAsComponentProps<V>`

The full prop contract for custom field components. Implement this so `AsField` can pass every resolved field state.

Key fields (excerpt — the full type is exported as `TAsComponentProps`):

```typescript
interface TAsBaseComponentProps {
  disabled?: boolean;
  hidden?: boolean;
}

interface TAsComponentProps<V = unknown> extends TAsBaseComponentProps {
  onBlur: () => void;
  error?: string;
  model: { value: V };
  /** Phantom display value (paragraph/action). */
  value?: unknown;
  label?: string;
  description?: string;
  hint?: string;
  placeholder?: string;
  prefixIcon?: string;
  suffixIcon?: string;
  prefix?: string;
  suffix?: string;
  class?: Record<string, boolean> | string;
  style?: Record<string, string> | string;
  optional?: boolean;
  /** Present when `optional` is true, in both optional modes. `true` sets the default value; `false` sets `undefined`. */
  onToggleOptional?: (enabled: boolean) => void;
  /**
   * Set whenever `optional` is true (`"technical"` for an object, array,
   * tuple or union field). `"business"`: show no unset control and no "Not
   * set" placeholder; `"technical"`: the tri-state.
   */
  optionalMode?: TOptionalMode;
  /**
   * The value to write when the user empties the input: `undefined` (a
   * technical field, or any optional field on a create form), the field's
   * empty value on a business edit form (`""`, `null` or `false`), `""` (text,
   * a string key), `false` (a boolean) or `null` on a required field.
   */
  emptiedValue?: unknown;
  /**
   * Show the field as required (`*`, `aria-required`): `isFieldRequired` — the
   * value the field is left with once emptied is one the validator refuses (a
   * union's variant: by the union's rules), and the field is not read-only.
   */
  required?: boolean;
  readonly?: boolean;
  type: string;
  formAction?: TFormAction;
  name?: string;
  field?: FormFieldDef;
  options?: TFormEntryOptions[];
  maxLength?: number;
  autocomplete?: string;
  title?: string;
  level?: number;
  onRemove?: () => void;
  canRemove?: boolean;
  /** The name of the remove button: `@ui.array.remove.label`. */
  removeLabel?: string;
  arrayIndex?: number;
  path: string;
  valueHelp?: ValueHelpInfo;
  /**
   * The field's value as text, as a read-only field shows it (`TFormState.displayText`): its own
   * option's label, `Yes` / `No`, a code with its text (`Berlin (BER)`) — its `@ui.valueLabel`
   * sibling's, else its dictionary row's, the code alone until it arrives — else the value as text;
   * `""` for none. Call it where the text shows (a read-only field, the reference field while not
   * focused): the dictionary is read only then, never while the field is edited. Reactive.
   */
  displayText: () => string;
  singularLabel?: string;
  inputId: string;
  errorId: string;
  descId: string;
  /**
   * Stable id for the field's screen-reader-only "modified" status node —
   * the one `AsFieldShell`'s `status` slot renders. Always populated by
   * `AsField`; optional in the type so a standalone `AsFieldShell` mount can
   * leave it out (the shell falls back to `` `${inputId}-status` ``).
   */
  statusId?: string;
  /**
   * Pre-resolved `aria-describedby`: `errorId` when an error or hint is
   * present, else `descId`; `statusId` is appended space-separated while the
   * field is dirty, so AT reads "modified" together with the
   * error or description. `undefined` when there is nothing to point at.
   */
  ariaDescribedBy?: string;
  currencyCode?: string;
  unitCode?: string;
  precisionScale?: number;
  scale?: number;
  hasAdornment?: boolean;
}
```

### `TAsComponentEmits<V>`

```typescript
interface TAsComponentEmits<_V = unknown> {
  (e: "action", name: string): void;
}
```

### `TAsChangeType`

```typescript
type TAsChangeType = "update" | "array-add" | "array-remove" | "union-switch";
```

### `TAsTypeComponents`

The built-in type keys (all optional) plus an open index signature. A map needs entries only for the types its forms use — see [a narrow type map](/forms/field-types#a-narrow-type-map).

```typescript
type TAsTypeComponents = {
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
```

### `TAsUnionContext`

```typescript
interface TAsUnionContext {
  variants: FormUnionVariant[];
  currentIndex: Ref<number>;
  changeVariant: (index: number) => void;
}
```

### `TAsCollapsibleProps`

Exported. Public props contract for the standalone [`AsCollapsible`](#ascollapsible)
section component — see that entry for the annotated interface.

### `TAsCollapsibleSlots`

Exported. Slot contract for `AsCollapsible`: `title-extras`, `badges`,
`actions`, `body`, `empty` — every header slot renders inside `<summary>`.

```typescript
interface TAsCollapsibleSlots {
  "title-extras"(): unknown;
  badges(): unknown;
  actions(): unknown;
  body(): unknown;
  empty(): unknown;
}
```

## Other types

### `TFormState` / `TFormRule` / `TFormFieldCallbacks` / `TFormFieldRegistration`

Internal-ish but exported for advanced wrappers building their own field renderer. `TFormState` carries `displayText(field, value, opts?)`: the text a value of `field` shows as where a field shows it as text — [`displayValue`](/api/ui#displayvalue-holder-value-opts-codeof-value) with the field's own options and its `@ui.valueLabel` sibling's text (`opts`) and, on a field bound to a dictionary (`field.valueHelpInfo`), the dictionary row's text read through the form's client factory; else the value as text, `""` for none. Reactive. `useAsData().displayText` — also the `slotProps` bag's — reads the sibling for you; `AsField`'s `displayText` prop hands its result on. A hand-built `TFormState` (a test double) needs one.

```typescript
interface TFormState {
  // …
  displayText: (
    field: { valueHelpInfo?: ValueHelpInfo },
    value: unknown,
    opts?: TFormDisplayTextOptions,
  ) => string;
}

/** What `TFormState.displayText` reads besides the field and the value. */
interface TFormDisplayTextOptions {
  /** The field's own options (`@ui.form.options`, `@ui.form.fn.options`, a literal union's) — not the dictionary rows a dropdown lists. */
  options?: readonly TFormEntryOptions[];
  /** The field's `@ui.valueLabel` sibling: its text and arrangement. */
  siblingText?: { text: unknown; arrangement: ValueLabelArrangement };
}
```

`TFormRule` is the per-field validator signature:

```typescript
type TFormRule<TValue, TFormData, TContext> = (
  value: TValue,
  data: TFormData,
  context: TContext,
) => true | string;
```

### `AsFormPatchHandle`

Return type of [`useAsFormPatch()`](#useasformpatch) — the change-tracking surface also spread onto every `<AsForm>` slot and `defineExpose`d on the instance. Documented inline with the composable above. See [Change tracking](/forms/change-tracking).

### Re-exports from `@atscript/ui`

`setDefaultClientFactory`, `getDefaultClientFactory`, `resetDefaultClientFactory`, `ClientFactory`, `TypedClientFactory` — see [@atscript/ui — Client factory](/api/ui#client-factory).

`setDefaultOptionalMode`, `getDefaultOptionalMode`, `resolveOptionalMode`, `emptiedValue`, `TOptionalMode` — the optional-field mode helpers — and `UI_FORM_OPTIONAL_MODE`, the `@ui.form.optionalMode` key; `isFieldRequired`, the required marker's rule; see [@atscript/ui — Optional fields](/api/ui#optional-fields).

`FormFieldChange`, `FormDiffOptions`, `FormRebaseOptions` — change-tracking value shapes, re-exported so `useAsFormPatch()` consumers can type holding variables, `getPatch` options, and `rebaseOnto` options without reaching into the transitive `@atscript/ui` dep. See [@atscript/ui — Form diff engine](/api/ui#form-diff-engine).

`joinPath`, `hasFieldMeta`, `isFieldHidden`, `isFieldDisabled`, `isFieldReadonly` — framework-agnostic path/metadata helpers re-exported so container-renderer code can join dotted paths and check a field's own hidden / disabled / read-only state alongside the container composables without a second import. See [@atscript/ui — Path utilities](/api/ui#path-utilities) and [Field resolver](/api/ui#field-resolver).

## Cross-links

- [Forms — Hello World](/forms/hello-world)
- [Forms — Annotations Reference](/forms/annotations)
- [Forms — Field Types & Type Map](/forms/field-types)
- [Forms — Validation](/forms/validation)
- [Forms — Change tracking](/forms/change-tracking)
- [Forms — Arrays](/forms/arrays), [Nested Objects](/forms/nested-objects), [Unions](/forms/unions), [Tuples](/forms/tuples)
- [Forms — Dynamic Fields](/forms/dynamic-fields)
- [Forms — Grid Layout](/forms/grid-layout)
- [Forms — Actions](/forms/actions)
- [Forms — References (FK)](/forms/references)
- [Forms — Customization](/forms/customization), [Custom Components](/forms/custom-components), [Locale & Currency](/forms/locale)
- [@atscript/ui](/api/ui), [@atscript/ui-fns](/api/ui-fns)
