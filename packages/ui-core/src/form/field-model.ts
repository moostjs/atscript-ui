import {
  amountError,
  amountPath,
  deepEqual,
  fieldAmount,
  isTypedAmount,
  isObjectField,
  isArrayField,
  isUnionField,
  isTupleField,
  resolveFieldProp,
  resolveFormProp,
  resolveOptions,
  resolveAttrs,
  resolveSingularLabel,
  getFieldMeta,
  fieldText,
  UI_FORM_LABEL_SINGULAR,
  hasFieldMeta,
  isFieldHidden,
  isFieldDisabled,
  isFieldReadonly,
  createFieldValidator,
  buildGridClasses,
  resolveGridSpec,
  getCurrencyDisplayParts,
  extractMeasurement,
  numberAdornment,
  resolveMeasurement,
  refText,
  EXPECT_MAX_LENGTH,
  logValueError,
  withoutNaN,
  parentPrefix,
  soleValueMember,
  toMainUnit,
  typedAmount,
  META_DEFAULT,
  META_DESCRIPTION,
  META_LABEL,
  META_READONLY,
  UI_FORM_ACTION,
  UI_FORM_ATTR,
  UI_FORM_AUTOCOMPLETE,
  UI_FORM_CLASSES,
  UI_FORM_DISABLED,
  UI_FORM_FN_CLASSES,
  UI_FORM_FN_DESCRIPTION,
  UI_FORM_FN_HINT,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_PLACEHOLDER,
  UI_FORM_FN_PREFIX,
  UI_FORM_FN_STYLES,
  UI_FORM_FN_TITLE,
  UI_FORM_GRID_COL_SPAN,
  UI_FORM_GRID_ROW_SPAN,
  UI_FORM_HIDDEN,
  UI_FORM_HINT,
  UI_FORM_PLACEHOLDER,
  UI_FORM_PREFIX,
  UI_FORM_PREFIX_ICON,
  UI_FORM_PREFIX_REF,
  UI_FORM_STYLES,
  UI_FORM_SUFFIX,
  UI_FORM_SUFFIX_ICON,
  UI_FORM_SUFFIX_REF,
  UI_FORM_VALIDATE,
  WF_ACTION_WITH_DATA,
  listsDictionary,
  emptiedValue,
  isFieldRequired,
  resolveOptionalMode,
  type FormFieldDef,
  type GridSpanArgs,
  type Measurement,
  type TFormAction,
  type TFormEntryOptions,
  type TOptionalMode,
  type ValueHelpInfo,
} from "@atscript/ui";
import { buildFieldEntry, type TFnScope } from "@atscript/ui-fns";
import { computed, nextTick, ref, unref, watch, type ComputedRef, type Unit } from "../reactivity";
import { fixedAndComputed } from "../fixed-and-computed";
import { emptyScope } from "./child-fields";
import type { FieldScope, Flag, FormHandle } from "./context";
import { computedValueOf, isComputedField } from "./derived-values";
import { createField, type FieldState } from "./field";
import { createFieldAccess, isReportedWrite } from "./field-access";
import { fieldDisplayText } from "./field-data";
import { createOptionalField, isInInput, isUnloadedRow, noteSwitch } from "./optional-field";
import { afterPress } from "./press";
import { isUnchangedField } from "./same-form";
import { noteOwnWrite, noteStored, unionOf } from "./union-field";
import type { ValueHelpEnvironment } from "./value-help";
import { createValueHelpOptions } from "./value-help-options";

/** What a rendered field is given (reactive ones are followed). */
export interface FieldModelProps {
  /** Another one is followed while it is the same field (`isSameField`): its texts may differ. */
  field: FormFieldDef;
  /** The app's own error for it, below those of {@link FormHandle.errors}. */
  error?: string;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
}

/** What a rendered field takes from around it, besides its form. */
export interface FieldModelEnvironment extends ValueHelpEnvironment {
  /** Unique in the page, and the same in a server render: the ids start with it. */
  id: string;
  /** The nesting level around it; `-1` for the form's root field. */
  level: number;
  /** The locale numbers are written in; `undefined` for the runtime's. */
  locale: () => string | undefined;
  /** Leaves out the title of the root field. */
  hideRootTitle?: boolean;
}

/** The props of a field's component that never change. */
export interface FixedFieldProps {
  /** Validates the field; a leaf field also reports its value as changed when it is. */
  onBlur: () => void;
  /**
   * The value. A write is an edit; one of a dictionary's option goes through its pick. An amount
   * stored in the smallest unit (`@db.amount.minor`) is here text in the main one: `"19.99"`
   * for a stored `1999`.
   */
  model: { value: unknown };
  type: string;
  name: string;
  /** As it was at first; {@link ShownFieldProps.field} is the one now. */
  field: FormFieldDef;
  maxLength?: number;
  autocomplete?: string;
  prefixIcon?: string;
  suffixIcon?: string;
  /** The nesting level of a structured field (the root is 0). */
  level?: number;
  valueHelp?: ValueHelpInfo;
  /** The value as text. Call it where the text shows: it may read a dictionary. */
  displayText: () => string;
  /** The storage cap of the decimals. */
  precisionScale?: number;
  /** The field declares a currency, a unit, a prefix or a suffix, which may be empty now. */
  hasAdornment: boolean;
  inputId: string;
  errorId: string;
  descId: string;
  statusId: string;
  optionalMode?: TOptionalMode;
  /** What an emptied control writes. */
  emptiedValue: unknown;
}

/**
 * The props of a field's component that follow the form's data, the locale and the field's own
 * props. Those of `@ui.form.attr` are among them, and win.
 */
export interface ShownFieldProps {
  field: FormFieldDef;
  /** What a field without data shows (a paragraph, an action). */
  value: unknown;
  label: string;
  description?: string;
  hint?: string;
  placeholder?: string;
  formAction?: TFormAction;
  singularLabel?: string;
  style: unknown;
  optional: boolean;
  /** Switches the optional field on (its empty value) and off. */
  onToggleOptional?: (enabled: boolean) => void;
  /** The user switched the optional field on, and it has no value yet. Until they leave it. */
  switchedOn?: true;
  required: boolean;
  disabled: boolean;
  hidden: boolean;
  readonly: boolean;
  options?: TFormEntryOptions[];
  title?: string;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
  currencyCode?: string;
  unitCode?: string;
  prefix?: string;
  suffix?: string;
  scale?: number;
}

/**
 * A rendered field: what its component shows and binds. Started, it is registered with its form,
 * writes its derived value, reads the dictionary it lists, and an edit dismisses the server's
 * error on it.
 */
export interface FieldModel extends Unit {
  /** The absolute path; moves with its array row. */
  path: ComputedRef<string>;
  /**
   * The field its component is resolved for (`resolveComponent`): `props.field`, as a reference
   * field while its dictionary is too long for a dropdown. Reactive.
   */
  renderedAs: () => FormFieldDef;
  fixed: FixedFieldProps;
  /** Apart from {@link error} and {@link isDirty}, so that those do not renew every prop. */
  shown: ComputedRef<ShownFieldProps>;
  /**
   * What {@link shown} says, without a computed around all of it: after one function of the app threw,
   * that one says what it said before, for each of its parts. Here the others are the new ones.
   */
  readShown: () => ShownFieldProps;
  /** The error shown: the server's, else `props.error`, else the validation's. */
  error: ComputedRef<string | undefined>;
  isDirty: ComputedRef<boolean>;
  ariaDescribedBy: ComputedRef<string | undefined>;
  /** `@ui.form.classes` and the state classes, the error's included. Reactive. */
  classes: () => Record<string, boolean>;
  /** The classes of the field's place in the grid; `""` for the default place. */
  gridClasses: string;
  /** The position of the fields inside it; of the rules its control registers, for a leaf field. */
  scope: FieldScope;
  /** What the model of the field made in place of this one starts with. */
  state: () => FieldModelState;
}

/** What the user did with a rendered field. */
export interface FieldModelState extends FieldState {
  /** The value the form was last told of. */
  reported: unknown;
}

// `own || inherited` — static whenever both are.
function orFlag(own: Flag, inherited: Flag | undefined): Flag {
  if (own === true || !inherited) return own;
  if (own === false || inherited === true) return inherited;
  return computed(() => own.value || inherited.value);
}

/**
 * The type the control of `field` goes by: the declared one also for a `string | null`, whose field
 * is a union.
 */
const controlType = ({ type, customType, prop }: FormFieldDef): string =>
  customType && type === "union" && soleValueMember(prop)?.type.kind === "" ? customType : type;

/** A computed when dynamic, the static value otherwise. */
function maybeComputed<T>(
  isDynamic: boolean,
  dynamicFn: () => T,
  staticVal: T,
): T | ComputedRef<T> {
  return isDynamic ? computed(dynamicFn) : staticVal;
}

const computedIf = <T>(isDynamic: boolean, dynamicFn: () => T): ComputedRef<T> | undefined =>
  isDynamic ? computed(dynamicFn) : undefined;

// `@ui.form.classes` is a `multiple: true` annotation, so its metadata value is
// an ARRAY of class strings (one per annotation, append-merged) — spreading an
// array into the object would produce numeric keys ("0", "1") rendered as bogus
// class names, so normalize it to `{ class: true }` entries first.
function namesOf(classValue: unknown): Record<string, boolean> | undefined {
  if (typeof classValue === "string") return { [classValue]: true };
  return Array.isArray(classValue)
    ? Object.fromEntries(classValue.filter((c) => typeof c === "string").map((c) => [c, true]))
    : (classValue as Record<string, boolean> | undefined);
}

/**
 * The model of `props.field` rendered at `position`. `before`: the state of the model it takes the
 * place of, when the form's definition was read again and the field became another one.
 */
export function createFieldModel(
  form: FormHandle,
  position: FieldScope,
  props: FieldModelProps,
  env: FieldModelEnvironment,
  before?: FieldModelState,
): FieldModel {
  const { t, modelT, normalizedData } = form;
  if (props.field.inReadonly) {
    position = {
      ...position,
      lock: { disabled: position.lock?.disabled ?? false, readonly: true },
    };
  }
  const access = createFieldAccess(form, position);
  const { rootFormData, formContext, joinPath, buildPath, getByPath, setByPath } = access;
  const { shownAt, buildScope } = access;
  const absolutePath = joinPath(() => props.field.path);

  // A structured field or a union: a union takes a level slot too, as the variant's chrome must
  // render at the union's own depth (not as root).
  const isUnion = isUnionField(props.field);
  const isContainer =
    isUnion || isObjectField(props.field) || isArrayField(props.field) || isTupleField(props.field);
  const level = isContainer ? env.level + 1 : undefined;
  // Root field marker — the structured field rendered directly under the form
  // (its prop IS the form's annotated interface). Root title/description are
  // FORM-level fns `(data, context)`, not field-style fns.
  const isRoot = level === 0;

  // A text of the model in the app's language, read where it is shown, so a locale switch shows.
  // A static one is read from the field as it is now and translated here; a dynamic one (a
  // computed: a fn's result) is already translated by the resolver.
  const textNow = (key: string) => fieldText(props.field.prop, key, modelT()) as string | undefined;
  const shownText = (key: string, dynamic: ComputedRef<string | undefined> | undefined) =>
    dynamic ? dynamic.value : textNow(key);

  // For all but the texts, which alone may differ in a later `props.field`.
  const prop = props.field.prop;

  // The field as the component gets it: the last one while nothing in it is new, so that a def made
  // again at every render does not render every control again.
  let given = props.field;
  let handedOn = given;
  function fieldNow(): FormFieldDef {
    const now = props.field;
    if (now !== given) {
      given = now;
      if (!isUnchangedField(handedOn, now)) handedOn = now;
    }
    return handedOn;
  }

  // The casts on the reads below are the value types the annotations declare (ui's
  // plugin, atscript core): `getFieldMeta` is typed by the app's generated
  // `AtscriptMetadata`, which need not declare these keys.
  const staticText = (key: string) => getFieldMeta(prop, key) as string | undefined;

  // ── Static reads (always) ──────────────────────────────────
  const autocomplete = staticText(UI_FORM_AUTOCOMPLETE);
  const maxLength = (getFieldMeta(prop, EXPECT_MAX_LENGTH) as { length: number } | undefined)
    ?.length;
  const prefixIcon = staticText(UI_FORM_PREFIX_ICON);
  const suffixIcon = staticText(UI_FORM_SUFFIX_ICON);

  // Resolved while the form def is built, so the `ref` chain is walked exactly once per field.
  const valueHelp = props.field.valueHelpInfo;

  // ── Measurement / adornment resolution (sibling-ref aware) ────
  // Currency, unit and storage scale: core `resolveMeasurement` resolves them —
  // the rule a table cell writes the number by too. Raw reads are one-shot
  // (static keys).
  const declared = { ...extractMeasurement(prop), ...fieldAmount(props.field) };
  // An amount stored in the smallest unit: its input shows and takes the main one.
  const isAmount = isTypedAmount(props.field);
  // A union that is no amount shows its value as it is: a currency beside it would lie.
  const measurement =
    isUnion && declared.minor && !isAmount ? { precisionScale: declared.precisionScale } : declared;

  // Whether the field carries ANY adornment-driving annotation (`numberAdornment`, the key list a
  // form field's type follows too): the control's prefix / suffix chrome shows also while a
  // sibling-ref source is empty (else it would flicker on/off as the user selects the source value).
  const hasAdornment = numberAdornment(prop) !== undefined || isAmount;

  // A path below this field's position (`shipping.currency` next to
  // `shipping.amount`), read from the form data: the `.ref` siblings and the
  // `@ui.valueLabel` text.
  const read = (path: string) => shownAt(buildPath(path));

  let measured: ComputedRef<Measurement> | undefined;
  let resolvedPrefix: ComputedRef<string | undefined> | undefined;
  let resolvedSuffix: ComputedRef<string | undefined> | undefined;

  if (hasAdornment) {
    const prefixRefField = staticText(UI_FORM_PREFIX_REF);
    const suffixRefField = staticText(UI_FORM_SUFFIX_REF);
    // The currency of a list's items stands next to the list.
    const m = computed(() =>
      props.field.amountFrom
        ? resolveMeasurement(
            measurement,
            amountPath(props.field, absolutePath.value),
            shownAt,
            env.locale(),
          )
        : resolveMeasurement(measurement, props.field.path, read, env.locale()),
    );
    measured = m;

    // An explicit adornment, else its `.ref` sibling's text.
    const adornment = (key: string, ref: string | undefined) =>
      textNow(key) || refText(props.field.path, ref, read);

    // Prefix: explicit @ui.form.prefix wins → .ref → currency narrow symbol.
    resolvedPrefix = computed<string | undefined>(() => {
      const explicit = adornment(UI_FORM_PREFIX, prefixRefField);
      if (explicit !== undefined) return explicit;
      const code = m.value.currency;
      return code ? getCurrencyDisplayParts(code, env.locale()).symbol : undefined;
    });

    // Suffix: explicit @ui.form.suffix wins → .ref → unit code.
    resolvedSuffix = computed<string | undefined>(
      () => adornment(UI_FORM_SUFFIX, suffixRefField) ?? m.value.unit,
    );
  }
  // ── Amounts in the smallest unit ─────────────────────────────
  /** Where the decimal point stands; `undefined` while the currency is missing or unknown. */
  const amountDigits = () => measured?.value.minorDigits;
  /** Without its digits a number typed for an amount could mean anything. */
  const amountLock = isAmount ? computed(() => amountDigits() === undefined) : undefined;
  function amountHint(): string | undefined {
    if (!amountLock?.value) return undefined;
    const path = amountPath(props.field, absolutePath.value);
    const currency =
      measurement.currencyCode ?? refText(path, measurement.currencyRefField, shownAt);
    if (currency) return t("UI_FORM_UNKNOWN_CURRENCY", { currency });
    return unref(givenReadonly) || unref(shownDisabled) ? undefined : t("UI_FORM_CHOOSE_CURRENCY");
  }
  const mainUnit = (stored: unknown): string | undefined => {
    const digits = amountDigits();
    return digits === undefined ? undefined : toMainUnit(stored, digits);
  };

  // `@ui.form.label.singular` lives on the array prop; fall back to the
  // item prop, then to "item" (`UI_ITEM`).
  const singularLabelOf = () =>
    isArrayField(props.field)
      ? textNow(UI_FORM_LABEL_SINGULAR) ||
        resolveSingularLabel(props.field.itemField.prop, t, modelT())
      : undefined;

  // ── Stable a11y ids (shared with the control) ──────────────
  const inputId = env.id;
  const errorId = `${inputId}-err`;
  const descId = `${inputId}-desc`;
  const statusId = `${inputId}-status`;
  const wfActionWithData = staticText(WF_ACTION_WITH_DATA);
  let lastFormAction: TFormAction | undefined;
  // The same object while id and label are unchanged: it is a prop of the field's component.
  const formActionOf = (): TFormAction | undefined => {
    const action = fieldText(props.field.prop, UI_FORM_ACTION, modelT()) as
      | { id: string; label?: string }
      | undefined;
    const id = action?.id ?? wfActionWithData;
    if (id === undefined) return undefined;
    const label = action?.label ?? textNow(META_LABEL) ?? props.field.name;
    if (lastFormAction?.id !== id || lastFormAction.label !== label) lastFormAction = { id, label };
    return lastFormAction;
  };

  // ── Grid footprint (static; empty for the default one) ─────
  const gridClasses = buildGridClasses(
    resolveGridSpec(
      getFieldMeta(prop, UI_FORM_GRID_COL_SPAN) as GridSpanArgs | undefined,
      getFieldMeta(prop, UI_FORM_GRID_ROW_SPAN) as GridSpanArgs | undefined,
    ),
  );

  // Write-only on an edit form: an empty input keeps the stored value.
  const kept = form.optional.kept.value.has(absolutePath.value) === true;

  // ── Cached validator (created once per prop: it words the errors) ──
  let validator: { prop: FormFieldDef["prop"]; validate: ReturnType<typeof createFieldValidator> };
  function validatorNow() {
    const now = props.field.prop;
    if (validator?.prop !== now) {
      const validate = createFieldValidator(now, {
        rootOnly: isContainer,
        t,
        served: () => modelT() === undefined,
        picker: props.field.picker,
        kept,
        reword: (error, value) => {
          const digits = amountDigits();
          if (digits === undefined) return error;
          return amountError(
            error,
            value,
            { currency: measured!.value.currency, digits },
            env.locale(),
          );
        },
      });
      validator = { prop: now, validate };
    }
    return validator.validate;
  }

  // ── `@ui.form.fn.value` ─────────────────────────────────────
  /**
   * The value `read` gives; none while it throws, as the data may not have what it reads yet. What
   * it throws is told once, and only when it still throws with the data settled: a field below may
   * compute what it reads.
   */
  function computedValue(read: () => unknown): ComputedRef<unknown> {
    let thrown: { error: unknown } | undefined;
    let told: string | undefined;
    const value = computed(() => {
      try {
        const result = read();
        thrown = told = undefined;
        return result;
      } catch (error) {
        if (!thrown) void nextTick().then(nextTick).then(tell);
        thrown = { error };
        return undefined;
      }
    });
    function tell() {
      void value.value;
      const last = thrown;
      thrown = undefined;
      if (!last || String(last.error) === told) return;
      told = String(last.error);
      (form.onError ?? logValueError)(last.error, absolutePath.value);
    }
    return value;
  }

  const union = unionOf(props.field);

  // What a computed field shows until it has written it.
  let unwritten: ComputedRef<unknown> | undefined;
  function getModel() {
    const value = unwritten?.value;
    return value === undefined ? getByPath(absolutePath.value) : withoutNaN(value);
  }

  function setModel(value: unknown) {
    const path = absolutePath.value;
    const before = getByPath(path);
    union?.noteWrite(value);
    if (value == null && isInInput()) {
      optional.stay();
      union?.stay();
    }
    setByPath(path, value);
    // Controls write here, so this is an edit of the user. What the app, the server or a function
    // writes into the data does not pass here, and keeps the server's error. A container's edits:
    // `writeWhole`, and `form.change` for its rows and variants.
    if (!isContainer && path && !Object.is(before, value)) form.dismissError?.(path);
  }

  // ── Optional toggle ─────────────────────────────────────────
  const optional = createOptionalField(form, position, props.field);
  function toggleOptional(on: boolean) {
    // Switched off by the user, a union keeps what its variants held.
    if (isUnion && !on) noteOwnWrite(fixed.model, { value: undefined });
    optional.toggle(on);
  }

  // ── Optional mode + emptied value (static per mount) ──
  const optionalMode = prop.optional
    ? resolveOptionalMode(props.field, form.optional.mode.value)
    : undefined;
  const emptyOpts = { mode: optionalMode, edit: form.optional.edit.value, kept };
  // What stands for a variant empties the union: an optional one is unset.
  const unsetsUnion = !!union?.field.prop.optional;
  const emptied = unsetsUnion ? undefined : emptiedValue(props.field, emptyOpts);

  // ── Declare all field properties ────────────────────────────
  let disabled: Flag;
  let hidden: Flag;
  let readonly: Flag;
  // The texts a fn computes; the others are read where they are shown (`shownText`).
  let label: ComputedRef<string | undefined> | undefined;
  let description: ComputedRef<string | undefined> | undefined;
  let hint: ComputedRef<string | undefined> | undefined;
  let placeholder: ComputedRef<string | undefined> | undefined;
  let title: ComputedRef<string | undefined> | undefined;
  let styles: unknown;
  let options: ReturnType<typeof resolveOptions> | ComputedRef<ReturnType<typeof resolveOptions>>;
  let attrs: Record<string, unknown> | ComputedRef<Record<string, unknown> | undefined> | undefined;
  // `@ui.form.fn.classes`, when the field has one.
  let fnClasses: (() => unknown) | undefined;
  let phantomValue: unknown;
  // Follows and writes `@ui.form.fn.value` of a read-only field.
  let derive: (() => () => void) | undefined;
  // The set-only placeholder of a write-only field (a built-in UI text, not the model's).
  let fallbackPlaceholder: (() => string) | undefined;

  const optionsOf = (scope: TFnScope) =>
    resolveOptions(props.field.prop, scope, props.field.labelsFrom, t, modelT());
  // Options without a fn: a plain `undefined` for the common field without any; else computed, as
  // the labels follow the locale. Resolved once here: the computed's first value is the check.
  const staticOptions = () => {
    const resolved = computed(() => optionsOf(emptyScope));
    return resolved.value === undefined ? undefined : resolved;
  };

  // Static — shared by both paths. A `derived` field is server-owned: always
  // read-only, never validated.
  const isDerived = props.field.derived === true;
  const staticReadonly = isDerived || getFieldMeta(prop, META_READONLY) !== undefined;

  if (props.field.allStatic) {
    // Fast path: no fn keys → no scope, no computeds.
    disabled = getFieldMeta(prop, UI_FORM_DISABLED) !== undefined;
    hidden = hasFieldMeta(prop, UI_FORM_HIDDEN);
    readonly = staticReadonly;

    // @db.writeOnly fields are sealed out of reads — the input always starts
    // empty, so default a set-only affordance unless a placeholder is declared.
    if (prop.metadata.has("db.writeOnly")) {
      fallbackPlaceholder = () => t("UI_FORM_HIDDEN_PLACEHOLDER");
    }
    styles = getFieldMeta(prop, UI_FORM_STYLES);
    options = staticOptions();
    attrs =
      getFieldMeta(prop, UI_FORM_ATTR) !== undefined ? resolveAttrs(prop, emptyScope) : undefined;

    // Phantom value: static
    phantomValue = props.field.phantom ? getFieldMeta(prop, META_DEFAULT) : undefined;
  } else {
    // Dynamic path. One pass over metadata keys so per-property static-vs-dynamic
    // branching costs O(N), not O(N × per-key getFieldMeta calls).
    const hasFn = new Set<string>();
    for (const key of prop.metadata.keys()) {
      const k = key as string;
      if (k.startsWith(UI_FORM_FN_PREFIX)) hasFn.add(k.slice(UI_FORM_FN_PREFIX.length));
    }
    const hasCustomValidators = getFieldMeta(prop, UI_FORM_VALIDATE) !== undefined;

    // ── Lazy scope construction ────────────────────────────────
    const needsBaseScope = hasFn.has("disabled") || hasFn.has("hidden") || hasFn.has("readonly");
    const needsFullScope =
      hasFn.has("label") ||
      hasFn.has("description") ||
      hasFn.has("hint") ||
      hasFn.has("placeholder") ||
      hasFn.has("classes") ||
      hasFn.has("styles") ||
      hasFn.has("options") ||
      hasFn.has("value") ||
      hasFn.has("attr") ||
      hasFn.has("title") ||
      hasCustomValidators;
    const needsScope = needsBaseScope || needsFullScope;

    // Base scope for constraints (no entry)
    const baseScope = needsScope
      ? computed(() => buildScope(shownAt(absolutePath.value)))
      : undefined;

    // Safe alias — guaranteed non-null when hasFn.has() is true (implies needsScope)
    const bs = baseScope as ComputedRef<TFnScope>;

    // ── Constraints (baseScope phase) ──────────────────────────
    disabled = maybeComputed(
      hasFn.has("disabled"),
      () => isFieldDisabled(prop, bs.value),
      getFieldMeta(prop, UI_FORM_DISABLED) !== undefined,
    );

    hidden = maybeComputed(
      hasFn.has("hidden"),
      () => isFieldHidden(prop, bs.value),
      getFieldMeta(prop, UI_FORM_HIDDEN) !== undefined,
    );

    readonly = maybeComputed(
      hasFn.has("readonly") && !isDerived,
      () => isFieldReadonly(props.field, bs.value),
      staticReadonly,
    );

    // ── Full scope with entry (derived from baseScope) ─────────
    const fullScope = needsFullScope
      ? computed<TFnScope>(() =>
          buildFieldEntry(props.field, bs.value, absolutePath.value, {
            get disabled() {
              return unref(disabled);
            },
            get hidden() {
              return unref(hidden);
            },
            get readonly() {
              return unref(readonly);
            },
            modelT: modelT(),
          }),
        )
      : undefined;

    // Safe alias — guaranteed non-null when hasFn.has() is true (implies needsFullScope)
    const fs = fullScope as ComputedRef<TFnScope>;

    // Root title/description are FORM-level fns `(data, context)` — resolved via
    // `resolveFormProp` with the bare form scope (`buildScope()` with no args),
    // as `createForm` does. Nested levels keep the field-style
    // `(v, data, context, entry)` resolution. Static fallbacks read the same keys.
    const rootScope = isRoot ? computed(() => buildScope()) : undefined;
    const resolveHeaderProp = (fnKey: string, staticKey: string) =>
      isRoot
        ? resolveFormProp<string>(
            props.field.prop,
            fnKey,
            staticKey,
            (rootScope as ComputedRef<TFnScope>).value,
          )
        : resolveFieldProp<string>(props.field.prop, fnKey, staticKey, fs.value);

    // ── Display props (full scope phase) ───────────────────────
    label = computedIf(
      hasFn.has("label"),
      () =>
        resolveFieldProp<string>(props.field.prop, UI_FORM_FN_LABEL, META_LABEL, fs.value) ??
        props.field.name,
    );

    description = computedIf(hasFn.has("description"), () =>
      resolveHeaderProp(UI_FORM_FN_DESCRIPTION, META_DESCRIPTION),
    );

    hint = computedIf(hasFn.has("hint"), () =>
      resolveFieldProp<string>(props.field.prop, UI_FORM_FN_HINT, UI_FORM_HINT, fs.value),
    );

    placeholder = computedIf(hasFn.has("placeholder"), () =>
      resolveFieldProp<string>(
        props.field.prop,
        UI_FORM_FN_PLACEHOLDER,
        UI_FORM_PLACEHOLDER,
        fs.value,
      ),
    );

    styles = maybeComputed(
      hasFn.has("styles"),
      () => fixedAndComputed(prop, UI_FORM_FN_STYLES, UI_FORM_STYLES, fs.value),
      getFieldMeta(prop, UI_FORM_STYLES),
    );

    // Not `maybeComputed`: its static argument would run `fn.options` once more
    // with an empty scope.
    options = hasFn.has("options") ? computed(() => optionsOf(fs.value)) : staticOptions();

    attrs = hasFn.has("attr")
      ? computed(() => resolveAttrs(prop, fs.value))
      : getFieldMeta(prop, UI_FORM_ATTR) !== undefined
        ? resolveAttrs(prop, emptyScope)
        : undefined;

    // ── Title (for structure/array/union fields) ───────────────
    title = computedIf(
      isContainer && hasFn.has("title"),
      () => resolveHeaderProp(UI_FORM_FN_TITLE, META_LABEL) ?? props.field.name,
    );

    // ── Classes (built below, with the inherited lock) ─────────
    if (hasFn.has("classes")) {
      fnClasses = () => resolveFieldProp(prop, UI_FORM_FN_CLASSES, undefined, fs.value);
    }

    // ── Phantom value (paragraph, action display) ──────────────
    phantomValue = props.field.phantom
      ? hasFn.has("value")
        ? computedValue(() => computedValueOf(props.field, fs.value))
        : getFieldMeta(prop, META_DEFAULT)
      : undefined;

    // ── Computed derived fields ────────────────────────────────
    if (isComputedField(props.field)) {
      const value = computedValue(() =>
        unref(readonly) && !unref(position.gone)
          ? computedValueOf(props.field, fs.value)
          : undefined,
      );
      const written = ref(false);
      unwritten = computed(() => (written.value ? undefined : value.value));
      derive = () => {
        const stored = () => getByPath(absolutePath.value);
        const holder = () => getByPath(parentPrefix(absolutePath.value).slice(0, -1));
        // Also when it comes out the same: the data may have lost it, with the object that held it
        // (another record, another row) or alone. Another value the app writes there stays.
        const stop = watch(
          [value, holder, () => stored() == null],
          ([newVal]) => {
            if (newVal === undefined) return;
            const next = withoutNaN(newVal);
            if (next !== undefined || stored() != null) setByPath(absolutePath.value, next);
          },
          { immediate: true },
        );
        written.value = true;
        return stop;
      };
    }
  }

  // ── Inherited lock + classes (shared by both paths) ─────────
  // A disabled / read-only structured field locks every field inside it (array
  // items, object and tuple members, union variants): its value cannot change
  // through them either. The field shows `own || inherited` and hands it on to
  // the fields inside it. Its own flag alone still drives `@ui.form.fn.value`'s
  // read-only write-back and the fn scope's `entry`: a lock never writes data.
  const { lock: parentLock } = position;
  const shownDisabled = orFlag(disabled, parentLock?.disabled);
  // A related row that a stored record does not have cannot be filled in either.
  const absent = optional.given ? computed(() => !optional.enabled.value) : undefined;
  const givenReadonly = orFlag(orFlag(readonly, parentLock?.readonly), absent);
  const shownReadonly = orFlag(givenReadonly, amountLock);

  // ── Hidden: its own flag, a related row that was not loaded, or an enclosing field's ──
  // The rules a control registers under a hidden field never run. The field's own rule, the form
  // validator's verdict, still runs: the form's banner shows its error.
  if (optional.given) {
    const unloaded = computed(() =>
      isUnloadedRow(props.field, (path) => getByPath(buildPath(path))),
    );
    hidden = orFlag(hidden, unloaded);
  }
  const shownHidden = orFlag(hidden, position.hidden);
  const scope: FieldScope = {
    ...position,
    ...(isContainer && {
      path: absolutePath,
      lock: { disabled: shownDisabled, readonly: shownReadonly },
    }),
    ...(hidden !== false && { hidden: shownHidden }),
    // An optional object that is switched off: its fields would switch it on again.
    ...(isContainer &&
      prop.optional && {
        gone: computed(() => unref(position.gone) || getByPath(absolutePath.value) == null),
      }),
  };

  // ── Required marker (`isFieldRequired`) ──────
  // The `*` and `aria-required`: the value the input writes emptied is one the
  // validator refuses — never while the field shows read-only.
  const refusesEmptied = union
    ? isFieldRequired(union.field, { readonly: false, variant: props.field })
    : isFieldRequired(props.field, { ...emptyOpts, readonly: false });
  const shownRequired: Flag = !refusesEmptied
    ? false
    : typeof givenReadonly === "boolean"
      ? !givenReadonly
      : computed(() => !givenReadonly.value);

  // A plain object unless a fn, the lock or the read-only state can change it.
  const staticClasses = namesOf(getFieldMeta(prop, UI_FORM_CLASSES));
  const classesOf = (isDisabled: boolean, isRequired: boolean): Record<string, boolean> => ({
    ...staticClasses,
    ...namesOf(fnClasses?.()),
    disabled: isDisabled,
    required: isRequired,
  });
  const classesBase =
    fnClasses || typeof shownDisabled !== "boolean" || typeof shownRequired !== "boolean"
      ? computed(() => classesOf(unref(shownDisabled), unref(shownRequired)))
      : classesOf(shownDisabled, shownRequired);

  // ── Validation rule (shared by both paths) ──────────────────
  // Always thread the form-data + context through the validator: even when
  // THIS field has no `@ui.form.validate`, a nested descendant might
  // (the root field's validator recurses through every child, and the
  // `@atscript/ui-fns` validator plugin reads `ctx.context.data` to peek
  // at sibling fields). Gating on `hasCustomValidators` here would make
  // the live-validation path leave `ctx.context` undefined for those
  // descendants — `data.fieldName` would resolve to `undefined` and a
  // cross-field rule like `(v, data) => v === data.newPassword` would
  // always fail on the live path even when the values match.
  //
  // `data` is the domain data (`data.fieldName` resolves to the field) with
  // the type's `@normalize.*` applied — the view a submit validates, so a rule
  // reading a sibling sees the same value live and on submit. The form computes
  // it once per data change; the getter keeps it unread (and untracked) by the
  // fields whose rules never read `data`.
  function formRule(v: unknown) {
    const { inOptional } = props.field;
    if (inOptional && getByPath(buildPath(inOptional)) == null) return true;
    if (unsetsUnion && v === undefined) return true;
    return validatorNow()(v, {
      get data() {
        return (
          normalizedData?.value ??
          (rootFormData() as { value: Record<string, unknown> }).value ??
          {}
        );
      },
      context: formContext.value,
      t,
      path: absolutePath.value,
    });
  }

  // ── Field state ─────────────────────────────────────────────
  const field = createField(
    form,
    position,
    {
      getValue: getModel,
      setValue: setModel,
      rules: isDerived ? [] : [formRule],
      path: () => absolutePath.value,
    },
    {
      derive,
      state: before,
    },
  );
  const { model, error: formError, isDirty } = field;

  // A control that writes a container as a whole (a multiselect, a union's text input). What
  // the app or a reset writes, and an edit of a row or a field inside, does not pass here.
  // `unreported`: the value before the first write that `onBlur` has not reported yet.
  let unreported: { before: unknown } | undefined;
  function writeWhole(value: unknown) {
    if (isReportedWrite()) {
      unreported = undefined;
      model.value = value;
      return;
    }
    const path = absolutePath.value;
    const before = model.value;
    const inside = Object.keys(form.errors?.value ?? {})
      .filter((p) => (path ? p.startsWith(`${path}.`) : p !== ""))
      .map((p) => ({ path: p, value: getByPath(p) }));
    model.value = value;
    if (deepEqual(before, model.value)) return;
    unreported ??= { before };
    if (path) form.dismissError?.(path);
    // An error inside is about the value it was raised for.
    for (const held of inside) {
      if (!deepEqual(getByPath(held.path), held.value)) form.dismissError?.(held.path);
    }
  }

  // 'update' is emitted on blur, and only when the value changed since the last emit.
  let lastEmittedValue: unknown = before ? before.reported : model.value;
  function takeEdited(current: unknown): boolean {
    if (isContainer) {
      const edited = unreported !== undefined && !deepEqual(unreported.before, current);
      unreported = undefined;
      return edited;
    }
    const edited = current !== lastEmittedValue;
    lastEmittedValue = current;
    return edited;
  }
  const onBlur = () => {
    field.onBlur();
    afterPress(() => {
      optional.switchedOn.value = false;
      union?.leave();
    });
    const current = model.value;
    if (takeEdited(current)) form.change("update", absolutePath.value, current);
  };

  // The value as text, where a control shows it as text (a read-only field, the reference field
  // while not focused): the form's one rule (`displayText`) with the field's own
  // options — not the dictionary rows a dropdown lists — and its `@ui.valueLabel` sibling. A
  // function the control calls where it shows the text, so the dictionary is read only then.
  const ownOptions = options;
  const amountText = isAmount ? (_: unknown, value: unknown) => mainUnit(value) : undefined;
  const textOf = fieldDisplayText(form.state, read, amountText);
  const displayText = () => textOf(props.field, model.value, unref(ownOptions));

  // A `select` / `radio` field bound to a dictionary with no options of its own lists the
  // dictionary's values. Its picks go through the value help's one pick
  // path, so the binding's fills apply; an empty value clears.
  const boundOptions = listsDictionary(props.field)
    ? createValueHelpOptions(
        form,
        position,
        { info: valueHelp!, model, onBlur, hidden: () => unref(shownHidden) },
        env,
      )
    : undefined;
  if (boundOptions) options = boundOptions.options;

  const error = computed(() => {
    const path = absolutePath.value;
    return (path ? form.errors?.value?.[path] : undefined) ?? props.error ?? formError.value;
  });

  const fixed: FixedFieldProps = {
    onBlur,
    model: {
      get value() {
        return (isAmount ? mainUnit(model.value) : undefined) ?? model.value;
      },
      set value(v: unknown) {
        if (isAmount && v !== undefined && v !== null && v !== "") {
          const digits = amountDigits();
          if (digits === undefined) return;
          v = typedAmount(props.field, v, digits);
        }
        if (isUnion) noteOwnWrite(fixed.model, { value: v });
        if (boundOptions && !boundOptions.overflow.value) boundOptions.pick(v);
        else if (isContainer) writeWhole(v);
        else model.value = v;
      },
    },
    type: controlType(props.field),
    name: props.field.name,
    field: props.field,
    maxLength,
    autocomplete,
    prefixIcon,
    suffixIcon,
    level,
    valueHelp,
    displayText,
    precisionScale: measurement.precisionScale,
    hasAdornment,
    inputId,
    errorId,
    descId,
    statusId,
    optionalMode,
    emptiedValue: emptied,
  };

  if (isUnion) {
    noteOwnWrite(fixed.model, {});
    if (isAmount) {
      noteStored(fixed.model, {
        get value() {
          return model.value;
        },
        set value(v) {
          noteOwnWrite(fixed.model, { value: v });
          writeWhole(v);
        },
      });
    }
    noteSwitch(fixed.model, optional);
  }

  // For allStatic fields this computed reads only the app's texts (the locale, the
  // served dicts) and the form def — never the data.
  const readShown = (): ShownFieldProps => {
    const titleValue =
      isRoot && env.hideRootTitle
        ? undefined
        : isContainer
          ? (shownText(META_LABEL, title ?? (isRoot ? undefined : label)) ?? props.field.name)
          : undefined;
    return {
      field: fieldNow(),
      value: unref(phantomValue),
      label: shownText(META_LABEL, label) ?? props.field.name,
      description: shownText(META_DESCRIPTION, description),
      hint: amountHint() ?? shownText(UI_FORM_HINT, hint),
      placeholder: shownText(UI_FORM_PLACEHOLDER, placeholder) ?? fallbackPlaceholder?.(),
      formAction: formActionOf(),
      singularLabel: singularLabelOf(),
      style: unref(styles),
      optional: optional.optional || !!absent?.value,
      onToggleOptional: optional.optional ? toggleOptional : undefined,
      ...(optional.switchedOn.value && { switchedOn: true }),
      required: unref(shownRequired),
      disabled: unref(shownDisabled),
      hidden: unref(hidden),
      readonly: unref(shownReadonly),
      options: unref(options),
      title: titleValue,
      onRemove: props.onRemove,
      canRemove: props.canRemove,
      removeLabel: props.removeLabel,
      arrayIndex: props.arrayIndex,
      // Resolved measurement + adornment props (computed when present, else undef).
      currencyCode: measured?.value.currency,
      unitCode: measured?.value.unit,
      prefix: resolvedPrefix?.value,
      suffix: resolvedSuffix?.value,
      // without an adornment, `resolveMeasurement`'s scale is the storage scale
      scale: measured ? measured.value.scale : measurement.precisionScale,
      ...unref(attrs),
    };
  };
  const shown = computed(readShown);

  // The ids of the control's texts: error and hint share `errorId`, the description owns
  // `descId`, the dirty status node `statusId`.
  const ariaDescribedBy = computed<string | undefined>(() => {
    // Not through `shown`, which has every function of the field in it.
    const dp = {
      hint: amountHint() ?? shownText(UI_FORM_HINT, hint),
      description: shownText(META_DESCRIPTION, description),
      ...unref(attrs),
    };
    const ids: string[] = [];
    if (error.value || dp.hint) ids.push(errorId);
    else if (dp.description) ids.push(descId);
    if (isDirty.value) ids.push(statusId);
    return ids.length > 0 ? ids.join(" ") : undefined;
  });

  let started = before !== undefined;
  function start(): () => void {
    const stops = [field.start()];
    if (!started) lastEmittedValue = model.value;
    started = true;
    if (boundOptions) stops.push(boundOptions.start());
    return () => {
      for (const stop of stops) stop();
    };
  }

  return {
    path: absolutePath,
    renderedAs: () =>
      boundOptions?.overflow.value ? { ...props.field, customType: "ref" } : props.field,
    fixed,
    shown,
    readShown,
    error,
    isDirty,
    ariaDescribedBy,
    classes: () => ({ ...unref(classesBase), error: !!error.value }),
    gridClasses,
    scope,
    state: () => ({ ...field.state(), reported: lastEmittedValue }),
    start,
  };
}
