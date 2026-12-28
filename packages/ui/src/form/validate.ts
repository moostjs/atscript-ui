import type {
  TAtscriptAnnotatedType,
  TAtscriptTypeArray,
  TAtscriptTypeComplex,
  TAtscriptTypeFinal,
  TAtscriptTypeObject,
  TError,
  TValidatorOptions,
  TValidatorPlugin,
} from "@atscript/typescript/utils";
import {
  CheckOnlyValidator,
  localizeErrors,
  normalizeForType,
  VALIDATOR_MESSAGES,
  Validator,
} from "@atscript/typescript/utils";
import {
  createDbValidatorPlugin,
  type DbValidationContext,
  writeOnlyPaths,
} from "@atscript/db/validator";
import {
  DB_REL_FK,
  EXPECT_MESSAGE,
  META_DEFAULT,
  META_READONLY,
  META_REQUIRED,
  UI_FORM_VALIDATE,
} from "../shared/annotation-keys";
import { isForeignKey, isValueHelpPicker } from "../value-help/extract-ref";
import { fixedValueOf } from "./field-type";
import { isSkippedNavField } from "./skipped-nav";
import { amountErrorIn } from "./amount";
import { validatorErrorsToMap } from "./error-utils";
import { isServerComputed, resolveOriginalProp } from "./create-form-def";
import { emptiedValue, takesEmpty, type TOptionalMode } from "./optional-mode";
import type { FormDef, FormFieldDef } from "./types";
import { isArrayField, isObjectField, isTupleField, isUnionField } from "./types";
import { formatLocaleOf } from "../i18n/format-locale";
import { getUiTexts, type UiT } from "../i18n/ui-texts";

/** Per-call options for the form validator function. */
export interface TFormValidatorCallOptions {
  /** The form's data, unwrapped (`formData.value`). */
  data: object;
  context?: Record<string, unknown>;
  /**
   * The app's texts: the `t` of `@ui.form.validate` rules and the language of
   * every message — validator messages are looked up by their code
   * (`MIN_LENGTH`, with the error's params) or, for a message of your own, by
   * its text: your translator first, then the texts the server served
   * (`/meta` `$i18n`). The active UI texts when omitted.
   */
  t?: UiT;
  /**
   * The app's locale, for the numbers in the message of an amount in the smallest unit
   * (`@db.amount.minor`), written as `formatLocaleOf` says. The runtime's when omitted.
   */
  locale?: string;
}

/** A form validator, see {@link getFormValidator}. */
export interface FormValidator {
  (callOpts: TFormValidatorCallOptions): Record<string, string>;
  /**
   * `data` with the type's `@normalize.*` applied (trimmed, case-folded, …),
   * judged with this validator's options — the value to validate and to
   * submit. Copy-on-change: `data` itself when nothing changes; never
   * validates.
   */
  normalize<T>(data: T): T;
}

/**
 * The code of the error a failing `@ui.form.validate` rule reports: its message is
 * worded with the app's `t` already (the rule's own `t`), so it is never looked up again.
 */
export const UI_FORM_VALIDATE_ERROR_CODE = "UI_FORM_VALIDATE";

/**
 * `error`'s message in the language of `t` (looked up by code or text, see
 * {@link TFormValidatorCallOptions.t}); the English message when `t` has none.
 * Its `details` are dropped first: only the message is read.
 *
 * A message that is final text is returned as it is: a rule's (`UI_FORM_VALIDATE`: worded
 * already), and, when `served` (the type's schema was translated by the server), every
 * message of the type's own annotations (`@expect.*` / `@meta.required` messages) — looking
 * a translated text up as an id would translate it twice. Codes are always looked up.
 */
function messageIn(error: TError, t: UiT, served?: boolean): string {
  if (error.code === UI_FORM_VALIDATE_ERROR_CODE || (served && error.custom)) return error.message;
  return localizeErrors([{ ...error, details: undefined }], (id, params) => {
    const text = t(id, params);
    return text === id ? undefined : text;
  })[0].message;
}

// ── Server-managed fields ────────────────────────────────────

const dbPlugin = createDbValidatorPlugin();
const INSERT_CONTEXT: DbValidationContext = { mode: "insert" };

/**
 * Always-on plugin for fields the server fills in, so a create form is not
 * blocked on them:
 * - a server-computed field (`@db.column.derived`, `@db.compute`,
 *   `@db.compute.host` — {@link isServerComputed}): read-only, never
 *   validated (not even a loaded value, which the user could not fix).
 * - a navigation field the form leaves out (`isSkippedNavField`): loaded
 *   related rows the form neither renders nor sends.
 * - an absent `@db.default*` / `@db.column.version` / `@db.onUpdate.inc` value
 *   — delegated to `@atscript/db`'s own insert-mode rule, so the key list has
 *   one owner.
 *   That rule passes every absent `@db.rel.FK` too (a nested related row can
 *   fill it), but a form fills the FK itself: the rule gets the field without
 *   its FK marker, so an empty FK still fails unless the database fills it (a
 *   `@db.default*` of its own).
 *
 * The db plugin reads its mode from the validation context, which here
 * carries the form's `{ data, context }` — it gets a view of `ctx` with the
 * insert context instead.
 */
const serverManagedPlugin: TValidatorPlugin = (ctx, def, value) => {
  if (isServerComputed(def) || isSkippedNavField(def)) return true;
  if (value !== undefined) return undefined;
  return dbPlugin(
    Object.create(ctx, { context: { value: INSERT_CONTEXT } }),
    withoutFk(def),
    value,
  );
};

const NO_PATHS: ReadonlySet<string> = new Set();

/**
 * The paths an edit form may leave empty although they are required: the
 * write-only ones (`writeOnlyPaths` of `@atscript/db`: a `@db.writeOnly`
 * field, the fields inside one, an object holding one). Reads never return
 * them, and a patch that leaves one out keeps the stored value. Never a path
 * inside an array: a new row needs its values. Empty for a create form.
 */
export function keptPaths(def: FormDef): ReadonlySet<string> {
  return def.edit ? writeOnlyPaths(def.type) : NO_PATHS;
}

/**
 * A required value left empty fails with code `REQUIRED` and its
 * `@expect.message`, else the code's text ("Must not be empty"), as
 * `@meta.required` reports a missing value (a number field may not carry
 * `@meta.required`). Empty is `undefined`, or `null` its type refuses (a
 * `T | null` takes it) — the type's own verdict, worded as missing — and `""`
 * on a value-help picker with a string foreign key ({@link isKeyText}; a
 * `@ui.valueHelp` binding on a plain string column takes `""`, as the server
 * does). A `@meta.required` field keeps the validator's own rule (its message).
 *
 * `""` counts for `pickers` only: the props of the fields the form renders as
 * a picker ({@link collectPickerProps}, or the per-field validator's own
 * `picker` prop) — not an array item, a tuple position or a union branch.
 *
 * Listed last, as the validator checks `@meta.required` after its plugins: an
 * absent value the server fills passes first ({@link serverManagedPlugin}),
 * and a field's own `@ui.form.validate` words its error.
 */
function missingValuePlugin(pickers: ReadonlySet<TAtscriptAnnotatedType>): TValidatorPlugin {
  return (ctx, def, value) => {
    if (value !== undefined && value !== null && value !== "") return undefined;
    if (def.optional || def.metadata.has(META_REQUIRED)) return undefined;
    const missing = value === "" ? pickers.has(def) && isKeyText(def) : !takesEmpty(def, value);
    if (!missing) return undefined;
    // A string per atscript core; the app's `AtscriptMetadata` need not declare it.
    const custom = def.metadata.get(EXPECT_MESSAGE) as string | undefined;
    ctx.error(custom || VALIDATOR_MESSAGES.REQUIRED, undefined, undefined, {
      code: "REQUIRED",
      custom: !!custom,
    });
    return false;
  };
}

/** A string foreign key, whose `""` is no key — unless its own `@meta.default` is `''`. */
function isKeyText(def: TAtscriptAnnotatedType): boolean {
  return (
    (def.type as TAtscriptTypeFinal).designType === "string" &&
    def.metadata.get(META_DEFAULT) !== "" &&
    isForeignKey(def)
  );
}

/** A view of `def` without its `@db.rel.FK` marker — `def` itself when it has none. */
function withoutFk(def: TAtscriptAnnotatedType): TAtscriptAnnotatedType {
  if (!def.metadata.has(DB_REL_FK)) return def;
  const metadata = new Map<string, unknown>(def.metadata);
  metadata.delete(DB_REL_FK);
  return Object.create(def, { metadata: { value: metadata } }) as TAtscriptAnnotatedType;
}

/**
 * The props of the fields `createFormDef` marked
 * {@link FormFieldDef.derived | derived}, at any depth: most causes —
 * `metaFields`, a writable view's own field, the form's mode — leave no
 * annotation the plugin above could read. The validator matches by prop, so a
 * prop that is also used where it is not derived (an interface's stamp below a
 * union of several types, too) stays validated. A recursive type's def graph
 * is cyclic: each field def is visited once.
 *
 * Each field's prop is read from `def.type`, the type the validator walks,
 * along the field's path — not from the field def: a def a Vue form holds
 * reactive hands out proxies of the props of a compiled type, which the
 * validator visits raw.
 */
function collectDerivedProps(def: FormDef): Set<TAtscriptAnnotatedType> {
  const derived = new Set<TAtscriptAnnotatedType>();
  const kept = new Set<TAtscriptAnnotatedType>();
  const seen = new Set<FormFieldDef>();
  const walkFields = (fields: FormFieldDef[], type: TAtscriptAnnotatedType): void => {
    for (const field of fields) {
      const prop =
        field.path === ""
          ? type
          : type.type.kind === "object"
            ? resolveOriginalProp(type as TAtscriptAnnotatedType<TAtscriptTypeObject>, field.path)
            : undefined;
      if (prop) walkField(field, prop);
    }
  };
  const walkField = (field: FormFieldDef, prop: TAtscriptAnnotatedType): void => {
    if (seen.has(field)) return;
    seen.add(field);
    if (field.derived) {
      derived.add(prop);
      return;
    }
    kept.add(prop);
    if (isObjectField(field)) return walkFields(field.objectDef.fields, prop);
    if (isArrayField(field))
      return walkField(field.itemField, (prop.type as TAtscriptTypeArray).of);
    // A tuple's positions, a union's variants: one per item, in order.
    const items = (prop.type as TAtscriptTypeComplex).items ?? [prop];
    if (isTupleField(field)) {
      field.itemFields.forEach((f, i) => walkField(f, items[i] ?? prop));
    } else if (isUnionField(field)) {
      field.unionVariants.forEach((v, i) => {
        const item = items[i] ?? prop;
        if (v.def) walkFields(v.def.fields, item);
        if (v.itemField) walkField(v.itemField, item);
      });
    }
  };
  walkFields(def.fields, def.type);
  for (const prop of kept) derived.delete(prop);
  return derived;
}

/**
 * The props of the fields the form renders as a value-help picker
 * ({@link FormFieldDef.picker}): every object property of `type` at any depth
 * (a nested object, an object row of an array, a union's object variant) that
 * {@link isValueHelpPicker} accepts — not an array item, a tuple position or a
 * union branch. Read from the type the validator walks, so the props are the
 * nodes it visits: a def a Vue form holds reactive hands out proxies of them.
 * A recursive type is visited once per node.
 */
function collectPickerProps(type: TAtscriptAnnotatedType): Set<TAtscriptAnnotatedType> {
  const pickers = new Set<TAtscriptAnnotatedType>();
  const seen = new Set<TAtscriptAnnotatedType>();
  const walk = (node: TAtscriptAnnotatedType): void => {
    if (seen.has(node)) return;
    seen.add(node);
    const t = node.type;
    if (t.kind === "object") {
      for (const prop of (t as TAtscriptTypeObject).props.values()) {
        if (isValueHelpPicker(prop)) pickers.add(prop);
        else walk(prop);
      }
    } else if (t.kind === "array") {
      walk((t as TAtscriptTypeArray).of);
    } else if (t.kind !== "") {
      for (const item of (t as TAtscriptTypeComplex).items) walk(item);
    }
  };
  walk(type);
  return pickers;
}

// ── Default validator plugin registry ────────────────────────
//
// Lets ui-fns (or any consumer) install validator plugins globally so
// `getFormValidator` / `createFieldValidator` pick them up without
// every caller having to thread plugins through.
let defaultValidatorPlugins: TValidatorPlugin[] = [];

/** Replace the default validator plugins applied to every form/field validator. */
export function setDefaultValidatorPlugins(plugins: TValidatorPlugin[]): void {
  defaultValidatorPlugins = plugins;
}

/** Get the currently registered default validator plugins. */
export function getDefaultValidatorPlugins(): TValidatorPlugin[] {
  return defaultValidatorPlugins;
}

/**
 * Returns a reusable validator for a whole FormDef.
 *
 * Validator is created once and reused on every call.
 * ATScript's @expect.* validation runs automatically; server-managed db
 * fields (every `derived` field, absent `@db.default*` / version) pass. A
 * required value left empty fails with code `REQUIRED` (every field; see
 * {@link missingValuePlugin}).
 * For custom `@ui.form.validate` rules, install ui-fns and pass its plugin via `opts.plugins`.
 *
 * It never changes the data: fields the type does not have stay, also with
 * `@expect.unknownProps 'strip'`, and are no error unless `opts.unknownProps`
 * says so, which wins over the type. It validates the data as given: apply
 * `@normalize.*` first with its `normalize(data)` and validate (and submit)
 * the result, as the server does.
 *
 * Errors are keyed by dotted path, worded in the language of `callOpts.t`.
 * A root-level error (a failing `@ui.form.validate` on the form's interface)
 * is keyed `__form`.
 */
export function getFormValidator(def: FormDef, opts?: Partial<TValidatorOptions>): FormValidator {
  const derived = collectDerivedProps(def);
  const derivedPlugin: TValidatorPlugin = (_ctx, prop) => (derived.has(prop) ? true : undefined);
  const pickers = collectPickerProps(def.type);
  const kept = keptPaths(def);
  // After the rules a field declares itself, which may still ask for a value.
  const keptPlugin: TValidatorPlugin = (ctx, _prop, value) =>
    value === undefined && kept.has(ctx.path) ? true : undefined;
  const options: Partial<TValidatorOptions> = {
    unknownProps: "ignore",
    ...opts,
    plugins: [
      ...(derived.size > 0 ? [derivedPlugin] : []),
      serverManagedPlugin,
      ...defaultValidatorPlugins,
      ...(opts?.plugins ?? []),
      ...(kept.size > 0 ? [keptPlugin] : []),
      missingValuePlugin(pickers),
    ],
  };
  const validator = new CheckOnlyValidator(def.type, options);
  const served = def.served === true;

  const validate = (callOpts: TFormValidatorCallOptions) => {
    const isValid = validator.validate(callOpts.data, true, {
      data: callOpts.data,
      context: callOpts.context ?? {},
      t: callOpts.t,
    });
    if (isValid) return {};

    const t = callOpts.t ?? getUiTexts().t;
    const locale = formatLocaleOf(callOpts.locale);
    return validatorErrorsToMap(
      validator.errors.map((e) => ({
        path: e.path,
        message: messageIn(amountErrorIn(e, def.type, callOpts.data, locale), t, served),
      })),
    );
  };
  return Object.assign(validate, {
    normalize: <T>(data: T): T => normalizeForType(def.type, data, options),
  });
}

// ── Field-level validator ────────────────────────────────────

/** Options for createFieldValidator. */
export interface TFieldValidatorOptions {
  /** Only report errors at the root path (for structure/array container validation). */
  rootOnly?: boolean;
  /** Words the fallback error (`UI_INVALID_VALUE`); the active UI texts when omitted. */
  t?: UiT;
  /**
   * Whether the prop's schema was served translated (read per validation): the messages of its
   * own annotations are then not looked up as ids again. Codes are still translated.
   */
  served?: () => boolean;
  /**
   * The prop is a field the form renders as a value-help picker
   * ({@link FormFieldDef.picker}): a required string foreign key left `""`
   * fails with code `REQUIRED` too, as the form validator reports it.
   */
  picker?: boolean;
  /**
   * The field sits at one of the form's {@link keptPaths}: an absent value
   * passes, as the form validator lets it.
   */
  kept?: boolean;
  /**
   * Says an error of the field's own value (`value`) in other words before it is translated:
   * those of an amount in the smallest unit, in the main one.
   *
   * @internal Shared with `@atscript/ui-core`.
   */
  reword?: (error: TError, value: unknown) => TError;
}

/**
 * Root-only plugin: passes every descendant without visiting it. Only
 * `object` / `array` / `tuple` roots use it — their root-path errors (shape,
 * length, a container-level `@ui.form.validate`) are all decided before the
 * walk descends, so skipping the children cannot change the root error. A
 * union or intersection root evaluates its branches AT the root path, where
 * a branch's verdict depends on its children — those keep the full walk.
 */
const skipDescendantsPlugin: TValidatorPlugin = (ctx) => (ctx.path === "" ? undefined : true);

/** An absent root value passes ({@link TFieldValidatorOptions.kept}). */
const absentPassesPlugin: TValidatorPlugin = (ctx, _prop, value) =>
  value === undefined && ctx.path === "" ? true : undefined;

/**
 * Whether a type kind is a container that carries its own children:
 * `object`, `array` or `tuple`. Union / intersection kinds are not
 * containers — they evaluate their branches at their own path.
 */
export function isContainerKind(kind: string): boolean {
  return kind === "object" || kind === "array" || kind === "tuple";
}

/**
 * The plugins a field's own value is judged with: the server-managed rules,
 * `rules`, then a value left empty ({@link missingValuePlugin}; `picker`: the
 * prop is a value-help picker's).
 */
function fieldPlugins(
  prop: TAtscriptAnnotatedType,
  picker: boolean | undefined,
  rules: TValidatorPlugin[],
): TValidatorPlugin[] {
  return [serverManagedPlugin, ...rules, missingValuePlugin(new Set(picker ? [prop] : []))];
}

/**
 * Creates a cached validator function for a single ATScript prop.
 *
 * The validator is created lazily on first call and reused.
 * Returns `true` when valid, or the first error message string when invalid,
 * worded in the language of `externalCtx.t` (else `opts.t`, else the active
 * UI texts) — looked up by the error's code, see {@link TFormValidatorCallOptions.t}.
 * The value is judged with the prop's `@normalize.*` applied, as a submit
 * judges it (the value itself is not changed). A required value left empty
 * fails with code `REQUIRED`, as the form validator reports it.
 * With `rootOnly`, an object / array / tuple prop is validated at its root
 * only (descendants are not walked — their errors would be discarded anyway).
 * `externalCtx.path` is where the value sits in the form data — the path a
 * `@ui.form.validate` rule's `entry.field` starts from.
 */
export function createFieldValidator(
  prop: TAtscriptAnnotatedType,
  opts?: TFieldValidatorOptions,
): (
  value: unknown,
  externalCtx?: { data: unknown; context: unknown; t?: UiT; path?: string },
) => true | string {
  let cached: CheckOnlyValidator | undefined;
  let options: Partial<TValidatorOptions>;
  // A container validated at its root only is not walked for normalizers:
  // they change strings inside it, which its own root checks (shape, length)
  // never read. Its children are judged normalized by their own fields. A
  // container rule (`@ui.form.validate`) does read them: it is judged on the
  // normalized value, as a submit judges it.
  const rootOfContainer = opts?.rootOnly === true && isContainerKind(prop.type.kind);
  const skipNormalize = rootOfContainer && !prop.metadata.has(UI_FORM_VALIDATE);

  return (value, externalCtx) => {
    if (!cached) {
      options = {
        // As the form's submit: an object of a union with a field more is no error.
        unknownProps: "ignore",
        plugins: [
          ...(rootOfContainer ? [skipDescendantsPlugin] : []),
          ...fieldPlugins(prop, opts?.picker, [
            ...defaultValidatorPlugins,
            ...(opts?.kept ? [absentPassesPlugin] : []),
          ]),
        ],
      };
      cached = new CheckOnlyValidator(prop, options);
    }
    const judged = skipNormalize ? value : normalizeForType(prop, value, options);
    if (cached.validate(judged, true, externalCtx)) return true;
    const t = externalCtx?.t ?? opts?.t ?? getUiTexts().t;
    const served = opts?.served?.();
    const say = (e: TError) =>
      messageIn(e.path === "" && opts?.reword ? opts.reword(e, judged) : e, t, served);
    if (opts?.rootOnly) {
      const rootError = cached.errors?.find((e) => e.path === "");
      return rootError ? say(rootError) : true;
    }
    const error = cached.errors?.[0];
    return (error && say(error)) || t("UI_INVALID_VALUE");
  };
}

// ── Required marker ──────────────────────────────────────────

/** Per prop: whether its type refuses an emptied value, keyed by value (and the picker rule). */
const refusedCache = new WeakMap<TAtscriptAnnotatedType, Map<string, boolean>>();

/** Options of {@link isFieldRequired}. */
interface TFieldRequiredOptions {
  mode?: TOptionalMode;
  edit?: boolean;
  kept?: boolean;
  readonly?: boolean;
  variant?: FormFieldDef;
}

/**
 * Whether `field` shows as required — the `*` of its label, `aria-required`:
 * the value the field is left with once the user empties it
 * is one the type's own rules refuse — its kind, `@expect.*`,
 * `@meta.required`, a value-help picker left unpicked; not a
 * `@ui.form.validate` rule, which may read other fields. That value is
 * {@link emptiedValue} (per `opts.mode`, the field's `resolveOptionalMode`,
 * `opts.edit`, the form's `FormDef.edit`, and `opts.kept`, {@link keptPaths}); `[]` for a required array;
 * for a required union, the emptied value of the variant it shows
 * (`opts.variant`), judged by the union's rules. Never for a phantom,
 * server-owned (`derived`) or read-only field, an object or a tuple, an
 * optional array or union, nor a union without `opts.variant`.
 * `opts.readonly` is the field's read-only state when the caller resolved it
 * (`@ui.form.fn.readonly`, an enclosing field's lock); `@meta.readonly` when
 * left out.
 */
export function isFieldRequired(field: FormFieldDef, opts?: TFieldRequiredOptions): boolean {
  const readonly = opts?.readonly ?? field.prop.metadata.has(META_READONLY);
  if (readonly || field.phantom || field.derived) return false;
  const value = leftEmpty(field, opts);
  if (value === undefined) return false;
  const prop = field.prop;
  let byValue = refusedCache.get(prop);
  if (!byValue) refusedCache.set(prop, (byValue = new Map()));
  const key = `${field.picker ? "picker:" : ""}${JSON.stringify(value)}`;
  let refused = byValue.get(key);
  if (refused === undefined) {
    const validator = new Validator(prop, { plugins: fieldPlugins(prop, field.picker, []) });
    refused = !validator.validate(value, true);
    byValue.set(key, refused);
  }
  return refused;
}

/** The value {@link isFieldRequired} judges: `undefined` for one no input leaves. */
function leftEmpty(field: FormFieldDef, opts?: TFieldRequiredOptions): unknown {
  // an object or a tuple keeps its fields / positions: never left empty
  if (isObjectField(field) || isTupleField(field)) return undefined;
  if (isUnionField(field)) {
    // a fixed value has no input that could be emptied
    return opts?.variant && !field.prop.optional && fixedValueOf(opts.variant.prop) === undefined
      ? leftEmpty(opts.variant)
      : undefined;
  }
  if (isArrayField(field)) return field.prop.optional ? undefined : [];
  return emptiedValue(field, opts);
}
