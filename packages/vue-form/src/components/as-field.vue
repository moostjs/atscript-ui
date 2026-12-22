<script setup lang="ts" generic="TFormData = any, TFormContext = any">
import { useAsValidatedField } from "../composables/use-as-field";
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
  listsDictionary,
  emptiedValue,
  isFieldRequired,
  resolveOptionalMode,
  resolveComponent,
  type FormFieldDef,
  type GridSpanArgs,
  type Measurement,
  type TFormAction,
} from "@atscript/ui";
import { fieldDisplayText } from "../composables/use-as-data";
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
  HIDDEN_KEY,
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
const {
  formState,
  rootFormData,
  formContext,
  joinPath,
  buildPath,
  getByPath,
  setByPath,
  buildScope,
} = useFormContext<TFormData, TFormContext>("AsField");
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

// `@ui.form.classes` is a `multiple: true` annotation, so its metadata value is
// an ARRAY of class strings (one per annotation, append-merged) — spreading an
// array into the object would produce numeric keys ("0", "1") rendered as bogus
// class names, so normalize it to `{ class: true }` entries first.
function buildFieldClasses(
  classValue: unknown,
  isDisabled: boolean,
  isRequired: boolean,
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
    required: isRequired,
  };
}

const prop = props.field.prop;

// The casts on the reads below are the value types the annotations declare (ui's
// plugin, atscript core): `getFieldMeta` is typed by the app's generated
// `AtscriptMetadata`, which need not declare these keys.
const staticText = (key: string) => getFieldMeta(prop, key) as string | undefined;

// ── Static reads (always) ──────────────────────────────────
const autocomplete = getFieldMeta(prop, UI_FORM_AUTOCOMPLETE);
const maxLength = (getFieldMeta(prop, EXPECT_MAX_LENGTH) as { length: number } | undefined)?.length;
const prefixIcon = getFieldMeta(prop, UI_FORM_PREFIX_ICON);
const suffixIcon = getFieldMeta(prop, UI_FORM_SUFFIX_ICON);

// ── Resolved annotation reads — done once at setup, surfaced to defaults ──
// Defaults read these as plain props instead of touching `field.prop`,
// so a custom swap component does not need to know about annotations.
// Value help is resolved while the form def is built (`FormFieldDef.valueHelpInfo`),
// so the `ref` chain is walked exactly once per field, not again per mount.
const valueHelp = props.field.valueHelpInfo;

// ── Measurement / adornment resolution (sibling-ref aware) ────
// Currency, unit and storage scale: core `resolveMeasurement` resolves them —
// the rule a table cell writes the number by too. Raw reads are one-shot
// (static keys).
const measurement = extractMeasurement(prop);

// Whether the field carries ANY adornment-driving annotation (`numberAdornment`,
// the key list a form field's type follows too). Surfaces as `hasAdornment` on
// `TAsComponentProps` so AsNumber / AsDecimal can render the merged-chrome shell
// consistently even when a sibling-ref source is currently empty (otherwise the
// shell would flicker on/off as the user selected the source value). Static
// value at AsField setup — never changes for a given mount.
//
// Also gates the locale wiring below — avoids the reactive subscribe cost on
// every form field, structured field, or action.
const hasAdornment = numberAdornment(prop) !== undefined;

// A path below this field's position (`shipping.currency` next to
// `shipping.amount`), read from the form data: the `.ref` siblings and the
// `@ui.valueLabel` text.
const read = (path: string) => getByPath(buildPath(path));

let measured: ComputedRef<Measurement> | undefined;
let resolvedPrefix: ComputedRef<string | undefined> | undefined;
let resolvedSuffix: ComputedRef<string | undefined> | undefined;

if (hasAdornment) {
  const { locale: _locale } = useAsLocale();
  const prefixLiteral = staticText(UI_FORM_PREFIX);
  const prefixRefField = staticText(UI_FORM_PREFIX_REF);
  const suffixLiteral = staticText(UI_FORM_SUFFIX);
  const suffixRefField = staticText(UI_FORM_SUFFIX_REF);
  const m = computed(() => resolveMeasurement(measurement, props.field.path, read, _locale.value));
  measured = m;

  // An explicit adornment, else its `.ref` sibling's text.
  const adornment = (key: string, literal: string | undefined, ref: string | undefined) =>
    literal ? userText(key, literal, modelT()) : refText(props.field.path, ref, read);

  // Prefix: explicit @ui.form.prefix wins → .ref → currency narrow symbol.
  resolvedPrefix = computed<string | undefined>(() => {
    const explicit = adornment(UI_FORM_PREFIX, prefixLiteral, prefixRefField);
    if (explicit !== undefined) return explicit;
    const code = m.value.currency;
    return code ? getCurrencyDisplayParts(code, _locale.value).symbol : undefined;
  });

  // Suffix: explicit @ui.form.suffix wins → .ref → unit code.
  resolvedSuffix = computed<string | undefined>(
    () => adornment(UI_FORM_SUFFIX, suffixLiteral, suffixRefField) ?? m.value.unit,
  );
}
const arrayField = isArrayField(props.field) ? props.field : undefined;
// `@ui.form.label.singular` lives on the array prop; fall back to the
// item prop, then to "item" (`UI_ITEM`).
const arrayItemProp = arrayField?.itemField.prop;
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
const formActionMeta = getFieldMeta(prop, UI_FORM_ACTION) as
  | { id: string; label?: string }
  | undefined;
const wfActionWithData = staticText(WF_ACTION_WITH_DATA);
let lastFormAction: TFormAction | undefined;
// The same object while id and label are unchanged: it is a prop of the field's component.
const formActionOf = (): TFormAction | undefined => {
  const id = formActionMeta?.id ?? wfActionWithData;
  if (id === undefined) return undefined;
  const text = modelT();
  const label =
    userText(UI_FORM_ACTION, formActionMeta, text)?.label ??
    (fieldText(prop, META_LABEL, text) as string | undefined) ??
    props.field.name;
  if (lastFormAction?.id !== id || lastFormAction.label !== label) lastFormAction = { id, label };
  return lastFormAction;
};

// ── Grid footprint (static — annotations are read-once) ─────
// `as-grid-item` already covers the col=12/row=1 default; only emit
// classes when the spec deviates from default.
const gridClasses = buildGridClasses(
  resolveGridSpec(
    getFieldMeta(prop, UI_FORM_GRID_COL_SPAN) as GridSpanArgs | undefined,
    getFieldMeta(prop, UI_FORM_GRID_ROW_SPAN) as GridSpanArgs | undefined,
  ),
);

const formOptional = inject(FORM_OPTIONAL_KEY, undefined);
// Write-only on an edit form: an empty input keeps the stored value.
const kept = formOptional?.kept.value.has(absolutePath.value) === true;

// ── Cached validator (created once per field) ────────────────
const formValidate = createFieldValidator(prop, {
  rootOnly: isStructured || isUnion,
  t,
  served: () => modelT() === undefined,
  picker: props.field.picker,
  kept,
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

// ── Optional mode + emptied value (static per mount) ──
// Outside `<AsForm>`: the app-wide mode and create-form semantics.
const optionalMode = props.field.prop.optional
  ? resolveOptionalMode(props.field, formOptional?.mode.value)
  : undefined;
const emptyOpts = { mode: optionalMode, edit: formOptional?.edit.value, kept };
const emptied = emptiedValue(props.field, emptyOpts);

// ── Component resolution ────────────────────────────────────
// The one order of fields, variants and cells (`resolveComponent`), read from
// the def. A dropdown whose dictionary is too long for one takes the search
// picker (`ref`).
const resolvedComponent = computed<Component | undefined>(() =>
  resolveComponent(
    boundOptions?.overflow.value ? { ...props.field, customType: "ref" } : props.field,
    { components: components?.value, types: types?.value },
  ),
);

// ── Declare all field properties ────────────────────────────
let disabled: Flag;
let hidden: Flag;
let optional: Flag;
let readonly: Flag;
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

const optionsOf = (scope: TFnScope) =>
  resolveOptions(prop, scope, props.field.labelsFrom, t, modelT());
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
  hasCustomValidators = false;

  // Constraints: static booleans
  disabled = getFieldMeta(prop, UI_FORM_DISABLED) !== undefined;
  hidden = hasFieldMeta(prop, UI_FORM_HIDDEN);
  optional = props.field.prop.optional ?? false;
  readonly = staticReadonly;

  // Display: static reads
  label = staticText(META_LABEL);
  description = staticText(META_DESCRIPTION);
  hint = staticText(UI_FORM_HINT);
  placeholder = staticText(UI_FORM_PLACEHOLDER);
  // @db.writeOnly fields are sealed out of reads — the input always starts
  // empty, so default a set-only affordance unless a placeholder is declared.
  if (prop.metadata.has("db.writeOnly")) fallbackPlaceholder = t("UI_FORM_HIDDEN_PLACEHOLDER");
  styles = getFieldMeta(prop, UI_FORM_STYLES);
  options = staticOptions();
  attrs =
    getFieldMeta(prop, UI_FORM_ATTR) !== undefined ? resolveAttrs(prop, emptyScope) : undefined;

  // Title: static (for structure/array/union fields)
  title = staticText(META_LABEL);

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

  optional = props.field.prop.optional ?? false;

  readonly = maybeComputed(
    hasFn.has("readonly") && !isDerived,
    () => isFieldReadonly(props.field, bs.value),
    staticReadonly,
  );

  // ── Full scope with entry (derived from baseScope) ─────────
  const scope = needsFullScope
    ? computed<TFnScope>(() =>
        buildFieldEntry(props.field, bs.value, absolutePath.value, {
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
    staticText(META_LABEL),
  );

  description = maybeComputed(
    hasFn.has("description"),
    () => resolveHeaderProp(UI_FORM_FN_DESCRIPTION, META_DESCRIPTION),
    staticText(META_DESCRIPTION),
  );

  hint = maybeComputed(
    hasFn.has("hint"),
    () => resolveFieldProp<string>(prop, UI_FORM_FN_HINT, UI_FORM_HINT, fs.value),
    staticText(UI_FORM_HINT),
  );

  placeholder = maybeComputed(
    hasFn.has("placeholder"),
    () => resolveFieldProp<string>(prop, UI_FORM_FN_PLACEHOLDER, UI_FORM_PLACEHOLDER, fs.value),
    staticText(UI_FORM_PLACEHOLDER),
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
          staticText(META_LABEL),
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

// ── Hidden: its own flag or an enclosing field's ──
// The rules a control registers under a hidden field never run (`useAsField`
// reads the flag). Provided where its own flag can be set; elsewhere the
// enclosing field's reaches through. The field's own rule, the form
// validator's verdict, still runs: the form's banner shows its error.
const shownHidden = orFlag(hidden, inject(HIDDEN_KEY, undefined));
if (hidden !== false) provide(HIDDEN_KEY, shownHidden);

// ── Required marker (`isFieldRequired`) ──────
// The `*` and `aria-required`: the value the input writes emptied is one the
// validator refuses — never while the field shows read-only.
const refusesEmptied = isFieldRequired(props.field, { ...emptyOpts, readonly: false });
const shownRequired: Flag = !refusesEmptied
  ? false
  : typeof shownReadonly === "boolean"
    ? !shownReadonly
    : computed(() => !shownReadonly.value);

// A plain object unless a fn, the lock or the read-only state can change it.
const staticClasses = getFieldMeta(prop, UI_FORM_CLASSES);
const classesOf = (isDisabled: boolean, isRequired: boolean) =>
  buildFieldClasses(fnClasses ? fnClasses() : staticClasses, isDisabled, isRequired);
const classesBase =
  fnClasses || typeof shownDisabled !== "boolean" || typeof shownRequired !== "boolean"
    ? computed(() => classesOf(unwrap(shownDisabled), unwrap(shownRequired)))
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
    path: absolutePath.value,
  });
}

// ── Field composable ────────────────────────────────────────
const {
  model,
  error: formError,
  onBlur: _onBlur,
  isDirty,
} = useAsValidatedField({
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

// The value as text, where a control shows it as text (a read-only field, the reference field
// while not focused): the form's one rule (`displayText`) with the field's own
// options — not the dictionary rows a dropdown lists — and its `@ui.valueLabel` sibling. A
// function the control calls where it shows the text, so the dictionary is read only then.
const ownOptions = options;
const textOf = fieldDisplayText(formState, read);
const displayText = () => textOf(props.field, model.value, unwrap(ownOptions));

// A `select` / `radio` field bound to a dictionary with no options of its own lists the
// dictionary's values. Its picks go through the value help's one pick
// path, so the binding's fills apply; an empty value clears.
const boundOptions = listsDictionary(props.field)
  ? useAsValueHelpOptions({
      info: valueHelp!,
      model,
      onBlur,
      hidden: () => unwrap(shownHidden),
    })
  : undefined;
if (boundOptions) options = boundOptions.options;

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
  const path = absolutePath.value;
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
  // Resolved-once props: annotation reads + ids
  valueHelp,
  displayText,
  // Static literal precision (the storage cap — composables pad to this).
  precisionScale: measurement.precisionScale,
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
    required: unwrap(shownRequired),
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
    currencyCode: measured?.value.currency,
    unitCode: measured?.value.unit,
    prefix: resolvedPrefix?.value,
    suffix: resolvedSuffix?.value,
    // without an adornment, `resolveMeasurement`'s scale is the storage scale
    scale: measured ? measured.value.scale : measurement.precisionScale,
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
    // moves with its array row
    path: absolutePath.value,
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
    @action="handleAction"
  />
  <div v-else class="as-field-missing">
    [{{ unwrap(label) ?? field.name }}] No component for type "{{
      field.customType ?? field.type
    }}"{{ field.component ? ` (component "${field.component}" not supplied)` : "" }}
  </div>
</template>
