<script setup lang="ts" generic="TFormData = any, TFormContext = any">
import { useAsField } from "../composables/use-as-field";
import { emptyScope } from "../composables/use-as-field-scope";
import { useAsOptionalField } from "../composables/use-as-optional-field";
import {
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
  userText,
  UI_FORM_LABEL_SINGULAR,
  hasFieldMeta,
  isFieldHidden,
  createFieldValidator,
  buildGridClasses,
  resolveGridSpec,
  getCurrencyDecimals,
  getCurrencyDisplayParts,
  DB_AMOUNT_CURRENCY,
  DB_AMOUNT_CURRENCY_REF,
  DB_COLUMN_PRECISION,
  DB_UNIT,
  DB_UNIT_REF,
  EXPECT_MAX_LENGTH,
  META_DEFAULT,
  META_DESCRIPTION,
  META_LABEL,
  META_READONLY,
  META_REQUIRED,
  UI_FORM_ACTION,
  UI_FORM_ATTR,
  UI_FORM_AUTOCOMPLETE,
  UI_FORM_CLASSES,
  UI_FORM_COMPONENT,
  UI_FORM_DISABLED,
  UI_FORM_FN_CLASSES,
  UI_FORM_FN_DESCRIPTION,
  UI_FORM_FN_DISABLED,
  UI_FORM_FN_HINT,
  UI_FORM_FN_LABEL,
  UI_FORM_FN_PLACEHOLDER,
  UI_FORM_FN_PREFIX,
  UI_FORM_FN_READONLY,
  UI_FORM_FN_STYLES,
  UI_FORM_FN_TITLE,
  UI_FORM_FN_VALUE,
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
  arrangeText,
  valueLabelOf,
  emptiedValue,
  resolveOptionalMode,
  type FormFieldDef,
  type TFormAction,
} from "@atscript/ui";
import { useAsData } from "../composables/use-as-data";
import { useAsValueHelpOptions } from "../composables/use-as-value-help-options";
import { useAsLocale, useAsTexts } from "../composables/use-as-locale";
import { useAsModelTexts } from "../composables/use-as-model-texts";
import { buildFieldEntry, type TFnScope } from "@atscript/ui-fns";
import {
  computed,
  inject,
  isRef,
  provide,
  useId,
  watch,
  type Component,
  type ComputedRef,
} from "vue";
import {
  ACTION_HANDLER_KEY,
  CHANGE_HANDLER_KEY,
  COMPONENTS_KEY,
  DISMISS_EXTERNAL_AT_KEY,
  ERRORS_KEY,
  FORM_NORMALIZED_DATA_KEY,
  FORM_OPTIONAL_KEY,
  HIDE_ROOT_TITLE_KEY,
  LEVEL_KEY,
  LOCK_KEY,
  PATH_PREFIX_KEY,
  TYPES_KEY,
} from "../composables/internal-keys";
import { useFormContext } from "../composables/use-form-context";

const props = defineProps<{
  field: FormFieldDef;
  error?: string;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
}>();

// ── Inject types, components, errors, action handler ─────────
const types = inject(TYPES_KEY);
const components = inject(COMPONENTS_KEY);
const errors = inject(ERRORS_KEY);
const hideRootTitle = inject(HIDE_ROOT_TITLE_KEY, false);
const handleAction = inject(ACTION_HANDLER_KEY, () => {});
const handleChange = inject(CHANGE_HANDLER_KEY, () => {});
const dismissExternalAt = inject(DISMISS_EXTERNAL_AT_KEY, () => {});
const normalizedFormData = inject(FORM_NORMALIZED_DATA_KEY, undefined);
// The app's UI texts: everything this field words (boolean labels, fallbacks)
// is worded with them, so a server render matches the client's.
const { t } = useAsTexts();
// The model's own texts (label, hint, prefix, option labels, …) are translated with the app's `t`
// too, unless the form's schema was served translated. Read where a text is shown, so a locale
// switch re-renders it.
const modelT = useAsModelTexts();

// ── Form context ────────────────────────────────────────────
const { rootFormData, formContext, joinPath, buildPath, getByPath, setByPath, buildScope } =
  useFormContext<TFormData, TFormContext>("AsField");
const absolutePath = joinPath(() => props.field.path);

// ── Structured field detection ──────────────────────────────
const isStructured =
  isObjectField(props.field) || isArrayField(props.field) || isTupleField(props.field);
const isUnion = isUnionField(props.field);

// ── Nesting level tracking ──────────────────────────────────
const parentLevel = inject(
  LEVEL_KEY,
  computed(() => -1),
);
const myLevel = isStructured || isUnion ? parentLevel.value + 1 : -1;
// Root field marker — the structured field rendered directly under AsForm
// (its prop IS the form's annotated interface). Root title/description are
// FORM-level fns `(data, context)`, not field-style fns.
const isRoot = myLevel === 0;

// Union fields take a level slot too — AsUnion dispatches the variant's
// component (AsObject / AsArray / etc.) directly, so the variant's chrome
// must render at the union's own depth (not as root).
if (isStructured || isUnion) {
  provide(
    PATH_PREFIX_KEY,
    computed(() => absolutePath.value),
  );
  provide(
    LEVEL_KEY,
    computed(() => myLevel),
  );
}

// Helper to unwrap value (handles both static and computed)
const unwrap = <T>(v: T | ComputedRef<T>): T => (isRef(v) ? v.value : v);

// A text of the model in the app's language. A static one (a plain value) is translated here; a
// dynamic one (a computed: a fn's result) is already translated by the resolver.
const shown = <T extends string | undefined>(key: string, v: T | ComputedRef<T>): T =>
  isRef(v) ? v.value : userText(key, v, modelT());

// Helper: returns a computed when dynamic, static value otherwise
function maybeComputed<T>(
  isDynamic: boolean,
  dynamicFn: () => T,
  staticVal: T,
): T | ComputedRef<T> {
  return isDynamic ? computed(dynamicFn) : staticVal;
}

type Flag = boolean | ComputedRef<boolean>;
// `own || inherited` — static whenever both are.
function orFlag(own: Flag, inherited: Flag | undefined): Flag {
  if (own === true || !inherited) return own;
  if (own === false || inherited === true) return inherited;
  return computed(() => own.value || inherited.value);
}

// Optional+required is intentionally treated as not-required here: undefined
// passes validation, so the `*` marker would mislead the user.
// `@ui.form.classes` is a `multiple: true` annotation, so its metadata value is
// an ARRAY of class strings (one per annotation, append-merged) — spreading an
// array into the object would produce numeric keys ("0", "1") rendered as bogus
// class names, so normalize it to `{ class: true }` entries first.
function buildFieldClasses(
  classValue: unknown,
  isDisabled: boolean,
  isRequired: boolean,
  isOptional: boolean,
): Record<string, boolean> {
  const normalized =
    typeof classValue === "string"
      ? { [classValue]: true }
      : Array.isArray(classValue)
        ? Object.fromEntries(classValue.filter((c) => typeof c === "string").map((c) => [c, true]))
        : (classValue as Record<string, boolean> | undefined);
  return {
    ...normalized,
    disabled: isDisabled,
    required: isRequired && !isOptional,
  };
}

const prop = props.field.prop;

// ── Static reads (always) ──────────────────────────────────
const autocomplete = getFieldMeta(prop, UI_FORM_AUTOCOMPLETE);
const maxLength = getFieldMeta(prop, EXPECT_MAX_LENGTH)?.length;
const componentName = getFieldMeta(prop, UI_FORM_COMPONENT);
const prefixIcon = getFieldMeta(prop, UI_FORM_PREFIX_ICON);
const suffixIcon = getFieldMeta(prop, UI_FORM_SUFFIX_ICON);

// ── Resolved annotation reads — done once at setup, surfaced to defaults ──
// Defaults read these as plain props instead of touching `field.prop`,
// so a custom swap component does not need to know about annotations.
// Value help is resolved while the form def is built (`FormFieldDef.valueHelpInfo`),
// so the `ref` chain is walked exactly once per field, not again per mount.
const valueHelp = props.field.valueHelpInfo;

// ── Measurement / adornment resolution (sibling-ref aware) ────
// Raw annotation reads (one-shot — these are static keys).
const currencyLiteral = getFieldMeta(prop, DB_AMOUNT_CURRENCY) as string | undefined;
const currencyRefField = getFieldMeta(prop, DB_AMOUNT_CURRENCY_REF) as string | undefined;
const unitLiteral = getFieldMeta(prop, DB_UNIT) as string | undefined;
const unitRefField = getFieldMeta(prop, DB_UNIT_REF) as string | undefined;
const prefixLiteral = getFieldMeta(prop, UI_FORM_PREFIX) as string | undefined;
const prefixRefField = getFieldMeta(prop, UI_FORM_PREFIX_REF) as string | undefined;
const suffixLiteral = getFieldMeta(prop, UI_FORM_SUFFIX) as string | undefined;
const suffixRefField = getFieldMeta(prop, UI_FORM_SUFFIX_REF) as string | undefined;
const precisionMeta = getFieldMeta(prop, DB_COLUMN_PRECISION) as
  | { precision: number; scale: number }
  | undefined;
const precisionScale = precisionMeta?.scale;

// Whether the field carries ANY adornment-driving annotation. Surfaces as
// `hasAdornment` on `TAsComponentProps` so AsNumber / AsDecimal can render
// the merged-chrome shell consistently even when a sibling-ref source is
// currently empty (otherwise the shell would flicker on/off as the user
// selected the source value). Static value at AsField setup — never
// changes for a given mount.
//
// Also gates the data + locale wiring below — avoids the reactive
// subscribe cost on every form field, structured field, or action.
const hasAdornment =
  currencyLiteral !== undefined ||
  currencyRefField !== undefined ||
  unitLiteral !== undefined ||
  unitRefField !== undefined ||
  prefixLiteral !== undefined ||
  prefixRefField !== undefined ||
  prefixIcon !== undefined ||
  suffixLiteral !== undefined ||
  suffixRefField !== undefined ||
  suffixIcon !== undefined;

let resolvedCurrencyCode: string | ComputedRef<string | undefined> | undefined;
let resolvedUnitCode: string | ComputedRef<string | undefined> | undefined;
let resolvedPrefix: string | ComputedRef<string | undefined> | undefined;
let resolvedSuffix: string | ComputedRef<string | undefined> | undefined;
let resolvedScale: number | ComputedRef<number | undefined> | undefined;

// A field of a namespace object (`shipping.amount`) has its siblings next to it
// (`shipping.currency`), not in the form's root: sibling reads go through its parent path.
const siblingPrefix = props.field.path.slice(0, props.field.path.lastIndexOf(".") + 1);

if (hasAdornment) {
  const _data = useAsData();
  const { locale: _locale } = useAsLocale();

  // Currency: literal wins; otherwise sibling-ref read.
  if (currencyLiteral !== undefined) {
    resolvedCurrencyCode = currencyLiteral;
  } else if (currencyRefField !== undefined) {
    const ref = _data.siblingValue<string>(siblingPrefix + currencyRefField);
    resolvedCurrencyCode = computed<string | undefined>(() => {
      const v = ref.value;
      return typeof v === "string" && v.length > 0 ? v : undefined;
    });
  }

  // Unit: literal wins; otherwise sibling-ref read.
  if (unitLiteral !== undefined) {
    resolvedUnitCode = unitLiteral;
  } else if (unitRefField !== undefined) {
    const ref = _data.siblingValue<string>(siblingPrefix + unitRefField);
    resolvedUnitCode = computed<string | undefined>(() => {
      const v = ref.value;
      return typeof v === "string" && v.length > 0 ? v : undefined;
    });
  }

  // Reads the current resolved currency/unit code through whichever shape
  // (literal string vs `computed<string | undefined>`) it landed in above.
  const readCode = (v: string | ComputedRef<string | undefined> | undefined): string | undefined =>
    isRef(v) ? v.value : v;

  // Prefix: explicit @ui.form.prefix wins → .ref → currency narrow symbol.
  const prefixRefValue = prefixRefField
    ? _data.siblingValue<string>(siblingPrefix + prefixRefField)
    : undefined;
  resolvedPrefix = computed<string | undefined>(() => {
    if (prefixLiteral !== undefined && prefixLiteral.length > 0) {
      return userText(UI_FORM_PREFIX, prefixLiteral, modelT());
    }
    if (prefixRefValue) {
      const v = prefixRefValue.value;
      if (typeof v === "string" && v.length > 0) return v;
    }
    // Fall back to currency symbol when resolved.
    const code = readCode(resolvedCurrencyCode);
    if (code) return getCurrencyDisplayParts(code, _locale.value).symbol;
    return undefined;
  });

  // Suffix: explicit @ui.form.suffix wins → .ref → unit code.
  const suffixRefValue = suffixRefField
    ? _data.siblingValue<string>(siblingPrefix + suffixRefField)
    : undefined;
  resolvedSuffix = computed<string | undefined>(() => {
    if (suffixLiteral !== undefined && suffixLiteral.length > 0) {
      return userText(UI_FORM_SUFFIX, suffixLiteral, modelT());
    }
    if (suffixRefValue) {
      const v = suffixRefValue.value;
      if (typeof v === "string" && v.length > 0) return v;
    }
    return readCode(resolvedUnitCode);
  });

  // Effective display scale: min(currencyDecimals, precisionScale) when
  // currency known; else currencyDecimals; else precisionScale; else undef.
  resolvedScale = computed<number | undefined>(() => {
    const code = readCode(resolvedCurrencyCode);
    const currDecimals = code ? getCurrencyDecimals(code, _locale.value) : undefined;
    if (currDecimals !== undefined && typeof precisionScale === "number") {
      return Math.min(currDecimals, precisionScale);
    }
    if (currDecimals !== undefined) return currDecimals;
    if (typeof precisionScale === "number") return precisionScale;
    return undefined;
  });
}
// `@ui.form.label.singular` lives on the array prop; fall back to the
// item prop, then to "item" (`UI_ITEM`).
const arrayItemProp = isArrayField(props.field) ? props.field.itemField.prop : undefined;
const singularLabelOf = () => {
  if (!arrayItemProp) return arrayItemProp;
  const text = modelT();
  return (
    (fieldText(prop, UI_FORM_LABEL_SINGULAR, text) as string | undefined) ||
    resolveSingularLabel(arrayItemProp, t, text)
  );
};

// ── Stable a11y ids (one trio per AsField mount, shared with defaults) ──
const _id = useId();
const inputId = `as-field-${_id}`;
const errorId = `${inputId}-err`;
const descId = `${inputId}-desc`;
const statusId = `${inputId}-status`;
const formActionMeta = getFieldMeta(prop, UI_FORM_ACTION);
const wfActionWithData = getFieldMeta(prop, WF_ACTION_WITH_DATA) as string | undefined;
let lastFormAction: TFormAction | undefined;
// The same object while id and label are unchanged: it is a prop of the field's component.
const formActionOf = (): TFormAction | undefined => {
  const id = formActionMeta?.id ?? wfActionWithData;
  if (id === undefined) return undefined;
  const text = modelT();
  const label =
    userText(UI_FORM_ACTION, formActionMeta, text)?.label ??
    fieldText(prop, META_LABEL, text) ??
    props.field.name;
  if (lastFormAction?.id !== id || lastFormAction.label !== label) lastFormAction = { id, label };
  return lastFormAction;
};

// ── Grid footprint (static — annotations are read-once) ─────
// `as-grid-item` already covers the col=12/row=1 default; only emit
// classes when the spec deviates from default.
const gridClasses = buildGridClasses(
  resolveGridSpec(
    getFieldMeta(prop, UI_FORM_GRID_COL_SPAN),
    getFieldMeta(prop, UI_FORM_GRID_ROW_SPAN),
  ),
);

// ── Cached validator (created once per field) ────────────────
const formValidate = createFieldValidator(prop, {
  rootOnly: isStructured || isUnion,
  t,
  served: () => modelT() === undefined,
  picker: props.field.picker,
});

// ── Helpers for v-model with absolute path support ──────────
function getModel() {
  return getByPath(absolutePath.value);
}

function setModel(value: unknown) {
  setByPath(absolutePath.value, value);
}

// ── Optional toggle ─────────────────────────────────────────
const { toggle: toggleOptional } = useAsOptionalField(props.field);

// ── Optional mode + emptied value (static per mount, since 0.1.205) ──
// Outside `<AsForm>`: the app-wide mode and create-form semantics.
const formOptional = inject(FORM_OPTIONAL_KEY, undefined);
const optionalMode = props.field.prop.optional
  ? resolveOptionalMode(props.field, formOptional?.mode.value)
  : undefined;
const emptied = emptiedValue(props.field, { mode: optionalMode, edit: formOptional?.edit.value });

// ── Component resolution ────────────────────────────────────
// Precedence: @ui.form.component (named) > @ui.form.type / @ui.type
// (structured-kind override stored as `customType`) > the field's
// structural `type`. For primitives `customType` is undefined — the
// `@ui.form.type` value was folded into `type` directly at create-def
// time, so the existing single-key lookup still matches.
const resolvedComponent = computed<Component | undefined>(() => {
  if (componentName) return components?.value?.[componentName];
  const map = types?.value;
  if (!map) return undefined;
  // a dropdown whose dictionary is too long for one falls back to the search picker
  if (boundOptions?.overflow.value && map.ref) return map.ref;
  return (
    (props.field.customType ? map[props.field.customType] : undefined) ?? map[props.field.type]
  );
});

// ── Declare all field properties ────────────────────────────
let disabled: Flag;
let hidden: Flag;
let optional: Flag;
let readonly: Flag;
let required: boolean | ComputedRef<boolean> | undefined;
let label: string | undefined | ComputedRef<string | undefined>;
let description: string | undefined | ComputedRef<string | undefined>;
let hint: string | undefined | ComputedRef<string | undefined>;
let placeholder: string | undefined | ComputedRef<string | undefined>;
let title: string | undefined | ComputedRef<string | undefined>;
let styles: unknown;
let options: ReturnType<typeof resolveOptions> | ComputedRef<ReturnType<typeof resolveOptions>>;
let attrs: Record<string, unknown> | ComputedRef<Record<string, unknown> | undefined> | undefined;
// `@ui.form.fn.classes`, when the field has one.
let fnClasses: (() => unknown) | undefined;
let phantomValue: unknown;
let hasCustomValidators: boolean;
// The set-only placeholder of a write-only field (a built-in UI text, not the model's).
let fallbackPlaceholder: string | undefined;

const optionsOf = (scope: Record<string, unknown>) =>
  resolveOptions(prop, scope, props.field.labelsFrom, t, modelT());
// Options without a fn: a plain `undefined` for the common field without any; else computed, as
// the labels follow the locale. Resolved once here: the computed's first value is the check.
const staticOptions = () => {
  const resolved = computed(() => optionsOf(emptyScope));
  return resolved.value === undefined ? undefined : resolved;
};

// Static — shared by both paths. A `derived` field is server-owned: always
// read-only, never marked required, never validated.
const isDerived = props.field.derived === true;
const staticReadonly = isDerived || getFieldMeta(prop, META_READONLY) !== undefined;
const hasMetaRequired = !isDerived && getFieldMeta(prop, META_REQUIRED) !== undefined;

if (props.field.allStatic) {
  // Fast path: no fn keys → no scope, no computeds.
  hasCustomValidators = false;

  // Constraints: static booleans
  disabled = getFieldMeta(prop, UI_FORM_DISABLED) !== undefined;
  hidden = hasFieldMeta(prop, UI_FORM_HIDDEN);
  optional = props.field.prop.optional ?? false;
  readonly = staticReadonly;

  // Required: based on @meta.required (skip for phantom)
  required = props.field.phantom ? undefined : hasMetaRequired;

  // Display: static reads
  label = getFieldMeta(prop, META_LABEL);
  description = getFieldMeta(prop, META_DESCRIPTION);
  hint = getFieldMeta(prop, UI_FORM_HINT);
  placeholder = getFieldMeta(prop, UI_FORM_PLACEHOLDER);
  // @db.writeOnly fields are sealed out of reads — the input always starts
  // empty, so default a set-only affordance unless a placeholder is declared.
  if (prop.metadata.has("db.writeOnly")) fallbackPlaceholder = t("UI_FORM_HIDDEN_PLACEHOLDER");
  styles = getFieldMeta(prop, UI_FORM_STYLES);
  options = staticOptions();
  attrs =
    getFieldMeta(prop, UI_FORM_ATTR) !== undefined ? resolveAttrs(prop, emptyScope) : undefined;

  // Title: static (for structure/array/union fields)
  title = getFieldMeta(prop, META_LABEL);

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
  hasCustomValidators = getFieldMeta(prop, UI_FORM_VALIDATE) !== undefined;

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
  const baseScope = needsScope ? computed(() => buildScope(getModel())) : undefined;

  // Safe alias — guaranteed non-null when hasFn.has() is true (implies needsScope)
  const bs = baseScope as ComputedRef<TFnScope>;

  // ── Constraints (baseScope phase) ──────────────────────────
  const boolOpts = { staticAsBoolean: true } as const;

  disabled = maybeComputed(
    hasFn.has("disabled"),
    () =>
      resolveFieldProp<boolean>(prop, UI_FORM_FN_DISABLED, UI_FORM_DISABLED, bs.value, boolOpts) ??
      false,
    getFieldMeta(prop, UI_FORM_DISABLED) !== undefined,
  );

  hidden = maybeComputed(
    hasFn.has("hidden"),
    () => isFieldHidden(prop, bs.value),
    getFieldMeta(prop, UI_FORM_HIDDEN) !== undefined,
  );

  optional = props.field.prop.optional ?? false;

  readonly = maybeComputed(
    hasFn.has("readonly") && !isDerived,
    () =>
      resolveFieldProp<boolean>(prop, UI_FORM_FN_READONLY, META_READONLY, bs.value, boolOpts) ??
      false,
    staticReadonly,
  );

  // Required: based on @meta.required (skip for phantom)
  required = props.field.phantom ? undefined : hasMetaRequired;

  // ── Full scope with entry (derived from baseScope) ─────────
  const scope = needsFullScope
    ? computed<TFnScope>(() =>
        buildFieldEntry(prop, bs.value, props.field.path, {
          type: props.field.type,
          component: componentName,
          name: props.field.name,
          optional: unwrap(optional),
          disabled: unwrap(disabled),
          hidden: unwrap(hidden),
          readonly: unwrap(readonly),
          modelT: modelT(),
        }),
      )
    : undefined;

  // Safe alias — guaranteed non-null when hasFn.has() is true (implies needsFullScope)
  const fs = scope as ComputedRef<TFnScope>;

  // Root title/description are FORM-level fns `(data, context)` — resolved via
  // `resolveFormProp` with the bare form scope (`buildScope()` with no args),
  // mirroring use-as-form.ts. Nested levels keep the field-style
  // `(v, data, context, entry)` resolution. Static fallbacks read the same keys.
  const rootScope = isRoot ? computed(() => buildScope()) : undefined;
  const resolveHeaderProp = (fnKey: string, staticKey: string) =>
    isRoot
      ? resolveFormProp<string>(prop, fnKey, staticKey, (rootScope as ComputedRef<TFnScope>).value)
      : resolveFieldProp<string>(prop, fnKey, staticKey, fs.value);

  // ── Display props (full scope phase) ───────────────────────
  label = maybeComputed(
    hasFn.has("label"),
    () =>
      resolveFieldProp<string>(prop, UI_FORM_FN_LABEL, META_LABEL, fs.value) ?? props.field.name,
    getFieldMeta(prop, META_LABEL),
  );

  description = maybeComputed(
    hasFn.has("description"),
    () => resolveHeaderProp(UI_FORM_FN_DESCRIPTION, META_DESCRIPTION),
    getFieldMeta(prop, META_DESCRIPTION),
  );

  hint = maybeComputed(
    hasFn.has("hint"),
    () => resolveFieldProp<string>(prop, UI_FORM_FN_HINT, UI_FORM_HINT, fs.value),
    getFieldMeta(prop, UI_FORM_HINT),
  );

  placeholder = maybeComputed(
    hasFn.has("placeholder"),
    () => resolveFieldProp<string>(prop, UI_FORM_FN_PLACEHOLDER, UI_FORM_PLACEHOLDER, fs.value),
    getFieldMeta(prop, UI_FORM_PLACEHOLDER),
  );

  styles = maybeComputed(
    hasFn.has("styles"),
    () => resolveFieldProp(prop, UI_FORM_FN_STYLES, UI_FORM_STYLES, fs.value),
    getFieldMeta(prop, UI_FORM_STYLES),
  );

  // Not `maybeComputed`: its static argument would run `fn.options` once more
  // with an empty scope.
  options = hasFn.has("options") ? computed(() => optionsOf(fs.value)) : staticOptions();

  const hasFnAttr = hasFn.has("attr");
  attrs = hasFnAttr
    ? computed(() => resolveAttrs(prop, fs.value))
    : getFieldMeta(prop, UI_FORM_ATTR) !== undefined
      ? resolveAttrs(prop, emptyScope)
      : undefined;

  // ── Title (for structure/array/union fields) ───────────────
  title =
    isStructured || isUnion
      ? maybeComputed(
          hasFn.has("title"),
          () => resolveHeaderProp(UI_FORM_FN_TITLE, META_LABEL) ?? props.field.name,
          getFieldMeta(prop, META_LABEL),
        )
      : undefined;

  // ── Classes (built below, with the inherited lock) ─────────
  if (hasFn.has("classes")) {
    fnClasses = () => resolveFieldProp(prop, UI_FORM_FN_CLASSES, undefined, fs.value);
  }

  // ── Phantom value (paragraph, action display) ──────────────
  phantomValue = props.field.phantom
    ? maybeComputed(
        hasFn.has("value"),
        () => resolveFieldProp(prop, UI_FORM_FN_VALUE, META_DEFAULT, fs.value),
        getFieldMeta(prop, META_DEFAULT),
      )
    : undefined;

  // ── Readonly watcher (computed derived fields) ─────────────
  if (hasFn.has("value") && !props.field.phantom) {
    const computedValue = computed(() => {
      if (unwrap(readonly)) return resolveFieldProp(prop, UI_FORM_FN_VALUE, META_DEFAULT, fs.value);
      return undefined;
    });

    watch(
      computedValue,
      (newVal) => {
        if (newVal !== undefined) {
          setByPath(absolutePath.value, newVal);
        }
      },
      { immediate: true },
    );
  }
}

// ── Inherited lock + classes (shared by both paths) ─────────
// A disabled / read-only structured field locks every field inside it (array
// items, object and tuple members, union variants): its value cannot change
// through them either. The field shows `own || inherited` and hands it on to
// the fields inside it. Its own flag alone still drives `@ui.form.fn.value`'s
// read-only write-back and the fn scope's `entry`: a lock never writes data.
const parentLock = inject(LOCK_KEY, undefined);
const shownDisabled = orFlag(disabled, parentLock?.disabled);
const shownReadonly = orFlag(readonly, parentLock?.readonly);
if (isStructured || isUnion) {
  provide(LOCK_KEY, { disabled: shownDisabled, readonly: shownReadonly });
}

// A plain object unless a fn or the lock can change it.
const staticClasses = getFieldMeta(prop, UI_FORM_CLASSES);
const classesOf = (isDisabled: boolean) =>
  buildFieldClasses(
    fnClasses ? fnClasses() : staticClasses,
    isDisabled,
    hasMetaRequired,
    optional as boolean,
  );
const classesBase =
  fnClasses || typeof shownDisabled !== "boolean"
    ? computed(() => classesOf(unwrap(shownDisabled)))
    : classesOf(shownDisabled);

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
// fields whose rules never read `data`. Outside `<AsForm>`: the raw data.
function formRule(v: unknown) {
  return formValidate(v, {
    get data() {
      return (
        normalizedFormData?.value ??
        (rootFormData() as { value: Record<string, unknown> }).value ??
        {}
      );
    },
    context: formContext.value,
    t,
  });
}

// ── Field composable ────────────────────────────────────────
const {
  model,
  error: formError,
  onBlur: _onBlur,
  isDirty,
} = useAsField({
  getValue: getModel,
  setValue: setModel,
  rules: isDerived ? [] : [formRule],
  path: () => absolutePath.value,
});

// Leaf fields emit 'update' on blur only when value changed since last emit.
let lastEmittedValue: unknown = model.value;
const onBlur =
  isStructured || isUnion
    ? _onBlur
    : () => {
        _onBlur();
        const current = model.value;
        if (current !== lastEmittedValue) {
          lastEmittedValue = current;
          handleChange("update", absolutePath.value, current);
        }
      };

// A `select` / `radio` field bound to a dictionary with no options of its own lists the
// dictionary's values (since 0.1.190). Its picks go through the value help's one pick
// path, so the binding's fills apply; an empty value clears.
const boundOptions =
  valueHelp &&
  options === undefined &&
  (props.field.type === "select" || props.field.type === "radio")
    ? useAsValueHelpOptions({ info: valueHelp, model, onBlur })
    : undefined;
if (boundOptions) options = boundOptions.options;

// `@ui.valueLabel` (since 0.1.190): the code shown with the text of a sibling field. Bound
// apart from the display props (like `isDirty`): it reads the data, next to the field.
const valueLabelMeta = valueLabelOf(prop);
let valueLabel: ComputedRef<string | undefined> | undefined;
if (valueLabelMeta) {
  const text = useAsData().siblingValue(siblingPrefix + valueLabelMeta.field);
  valueLabel = computed(() => {
    const v = model.value;
    if (v === undefined || v === null || v === "" || typeof v === "object") return undefined;
    return arrangeText(String(v), text.value, valueLabelMeta.arrangement);
  });
}

// Leaf-only per-keystroke external-error dismissal. Structured/union
// containers reach `dismissExternalAt` through `handleChange` instead.
if (!isStructured && !isUnion) {
  watch(model, (value, prev) => {
    if (value === prev) return;
    const path = absolutePath.value;
    if (path) dismissExternalAt(path);
  });
}

// Merged error: external errors map > prop > form composable error
const mergedError = computed(() => {
  const path = buildPath(props.field.path);
  return (path ? errors?.value?.[path] : undefined) ?? props.error ?? formError.value;
});

// Stable model wrapper — plain object with getter/setter
const slotModel = {
  get value() {
    return model.value;
  },
  set value(v: unknown) {
    if (boundOptions && !boundOptions.overflow.value) boundOptions.pick(v);
    else model.value = v;
  },
};

// ── Field-invariant props (setup-time constants) ──────────────
const invariantProps = {
  onBlur,
  model: slotModel,
  type: props.field.type,
  name: props.field.name,
  field: props.field,
  maxLength,
  autocomplete,
  prefixIcon,
  suffixIcon,
  level: isStructured || isUnion ? myLevel : undefined,
  // Resolved-once props: annotation reads + path/ids
  path: absolutePath.value,
  valueHelp,
  // Static literal precision (the storage cap — composables pad to this).
  precisionScale,
  // Whether AsField saw at least one adornment-driving annotation on this
  // field (currency / unit / prefix / suffix, literal or `.ref`). Used by
  // AsNumber / AsDecimal to pick the chrome path. Static — never changes.
  hasAdornment,
  inputId,
  errorId,
  descId,
  statusId,
  optionalMode,
  emptiedValue: emptied,
};

// ── Display props — cached separately from error state ────────
// For allStatic fields this computed reads only the app's texts (the locale, the
// served dicts) and the form def — never the data. Error-only changes skip
// re-evaluating all unwrap() calls.
const displayProps = computed(() => {
  const titleValue =
    isRoot && hideRootTitle
      ? undefined
      : isStructured || isUnion
        ? (shown(META_LABEL, title) ?? props.field.name)
        : undefined;
  return {
    value: unwrap(phantomValue),
    label: shown(META_LABEL, label) ?? props.field.name,
    description: shown(META_DESCRIPTION, description),
    hint: shown(UI_FORM_HINT, hint),
    placeholder: shown(UI_FORM_PLACEHOLDER, placeholder) ?? fallbackPlaceholder,
    formAction: formActionOf(),
    singularLabel: singularLabelOf(),
    style: unwrap(styles),
    optional: unwrap(optional),
    onToggleOptional: unwrap(optional) ? toggleOptional : undefined,
    required: required !== undefined ? unwrap(required) : undefined,
    disabled: unwrap(shownDisabled),
    hidden: unwrap(hidden),
    readonly: unwrap(shownReadonly),
    options: unwrap(options),
    title: titleValue,
    onRemove: props.onRemove,
    canRemove: props.canRemove,
    removeLabel: props.removeLabel,
    arrayIndex: props.arrayIndex,
    // Resolved measurement + adornment props (computed when present, else undef).
    currencyCode: unwrap(resolvedCurrencyCode),
    unitCode: unwrap(resolvedUnitCode),
    prefix: unwrap(resolvedPrefix),
    suffix: unwrap(resolvedSuffix),
    scale: unwrap(resolvedScale),
    ...unwrap(attrs),
  };
});

// ── Final component props — merges invariant + display + error state ──
// `as-grid-item` leads the class array so a bare custom root (one that skips
// AsFieldShell and binds only `props.class`) still gets the default full-width
// grid placement (`col-span-full row-span-1`). Components rendered through
// AsFieldShell already carry `as-grid-item` on the shell root, so the duplicate
// is harmless. `gridClasses` is empty at the default span and only emits a
// deviation like `col-span-6` — which overrides `as-grid-item` because the
// standalone `col-span-N` utility lands in UnoCSS's default layer, after the
// shortcuts layer. Vue flattens this {string, object, string} array and safely
// skips the empty `gridClasses`.
//
// `isDirty` is deliberately NOT folded in here — it is bound separately on the
// <component> (`:is-dirty="isDirty"`) so this computed keeps ZERO reactive deps
// on the change list for an allStatic field. Folding it in would invalidate
// EVERY field's display props on every change-list bump (each keystroke);
// binding it alongside `v-bind` lets Vue patch only that one prop instead.
const componentProps = computed(() => {
  const dp = displayProps.value;
  const err = mergedError.value;
  return {
    ...invariantProps,
    ...dp,
    error: err,
    class: ["as-grid-item", { ...unwrap(classesBase), error: !!err }, gridClasses],
  };
});

// `aria-describedby` resolves against the id set that defaults wire onto their
// inputs — error/hint share `errorId`, description owns `descId`, and the
// dirty status node owns `statusId`. Bound SEPARATELY from `componentProps`
// (like `isDirty`, see above) because it reads the change list: folding it back
// into the memoised display props would re-merge every field's props on every
// change-list bump. Vue patches this one prop instead.
const ariaDescribedBy = computed<string | undefined>(() => {
  const dp = displayProps.value;
  const err = mergedError.value;
  const ids: string[] = [];
  if (err || dp.hint) ids.push(errorId);
  else if (dp.description) ids.push(descId);
  // Mirrors AsFieldShell's default `status` slot, which only renders the
  // sr-only node while dirty — no dangling idref on a clean field.
  if (isDirty.value) ids.push(statusId);
  return ids.length > 0 ? ids.join(" ") : undefined;
});
</script>

<template>
  <component
    v-if="resolvedComponent"
    :is="resolvedComponent"
    v-bind="componentProps"
    :is-dirty="isDirty"
    :ariaDescribedBy="ariaDescribedBy"
    :value-label="valueLabel"
    @action="handleAction"
  />
  <div v-else class="as-field-missing">
    [{{ unwrap(label) ?? field.name }}] No component for type "{{
      field.customType ?? field.type
    }}"{{ componentName ? ` (component "${componentName}" not supplied)` : "" }}
  </div>
</template>
