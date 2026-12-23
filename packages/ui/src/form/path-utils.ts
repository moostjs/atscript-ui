import type {
  TAtscriptAnnotatedType,
  TAtscriptDataType,
  TAtscriptTypeComplex,
  TAtscriptTypeObject,
  TUnionDiscriminator,
} from "@atscript/typescript/utils";
import { createDataFromAnnotatedType, detectDiscriminator } from "@atscript/typescript/utils";
import type { FormDef, FormFieldDef, FormUnionVariant } from "./types";
import { isArrayField, isObjectField, isTupleField, isUnionField } from "./types";
import { META_DEFAULT, UI_FORM_FN_VALUE } from "../shared/annotation-keys";
import { hasFieldMeta, resolveFieldProp } from "../shared/field-resolver";
import { isExactNumberText } from "../shared/exact-number";
import { isValueHelpPicker } from "../value-help/extract-ref";
import { isDbDefaulted, soleValueMember, unwritable } from "./db-column";
import { isDateInput } from "./field-type";
import { takesEmpty } from "./optional-mode";

// ── Path utilities ──────────────────────────────────────────

/**
 * Joins a dot-separated path prefix with a segment. Empty-safe on both
 * sides: an empty segment returns the prefix as-is, an empty prefix
 * returns the segment as-is (no leading/trailing dots).
 */
export function joinPath(prefix: string, segment: string): string {
  if (!segment) return prefix;
  return prefix ? `${prefix}.${segment}` : segment;
}

/**
 * The path of the object holding `path`, with its trailing dot — `""` at the
 * top: where a field's siblings are (`shipping.city` → `shipping.`).
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function parentPrefix(path: string): string {
  return path.slice(0, path.lastIndexOf(".") + 1);
}

/**
 * Gets a nested value by dot-separated path.
 * Always dereferences `obj.value` first (form data is wrapped in `{ value: domainData }`).
 * When `path` is empty, returns the root domain data (`obj.value`).
 */
export function getByPath(obj: Record<string, unknown>, path: string): unknown {
  const root = obj.value;
  if (!path) return root;
  const keys = path.split(".");
  let current: unknown = root;
  for (const key of keys) {
    if (current === null || current === undefined || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** A non-null, non-array object. */
export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** An array index path segment. */
const INDEX_RE = /^\d+$/;

/**
 * Sets a nested value by dot-separated path.
 * Always dereferences `obj.value` first (form data is wrapped in `{ value: domainData }`).
 * When `path` is empty, sets the root domain data (`obj.value = value`).
 * Creates missing containers on the way, the root included: an array where
 * the next segment is an index (`items.0.name`), else an object.
 */
export function setByPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  if (!path) {
    obj.value = value;
    return;
  }
  const keys = path.split(".");
  const last = keys.pop();
  if (last === undefined) return;
  const containerFor = (next: string) => (INDEX_RE.test(next) ? [] : {});
  if (obj.value === null || typeof obj.value !== "object") {
    obj.value = containerFor(keys[0] ?? last);
  }
  let current = obj.value as Record<string, unknown>;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    if (current[key] === null || current[key] === undefined || typeof current[key] !== "object") {
      current[key] = containerFor(keys[i + 1] ?? last);
    }
    current = current[key] as Record<string, unknown>;
  }
  current[last] = value;
}

/**
 * Deletes the own key at a dot-separated path (form-data wrapper aware — derefs
 * `obj.value` first). Walks to the parent WITHOUT vivifying intermediate nodes:
 * if any ancestor is missing, the call is a no-op (nothing to delete).
 *
 * Unlike `setByPath(obj, path, undefined)`, this leaves NO own key behind — the
 * leaf reads as absent (`'k' in parent === false`), so the cleared data holds
 * the same keys as data that never had the field. Used by
 * {@link applyFormChanges} to apply a clear-to-`undefined` change as a delete.
 *
 * Empty path clears the root domain value (`obj.value = undefined`).
 */
export function deleteByPath(obj: Record<string, unknown>, path: string): void {
  if (!path) {
    obj.value = undefined;
    return;
  }
  const keys = path.split(".");
  const last = keys.pop();
  if (last === undefined) return;
  let current: unknown = obj.value;
  for (const key of keys) {
    if (current === null || current === undefined || typeof current !== "object") return;
    current = (current as Record<string, unknown>)[key];
  }
  if (current === null || current === undefined || typeof current !== "object") return;
  delete (current as Record<string, unknown>)[last];
}

// ── createFormData ──────────────────────────────────────────

/** The data path of one of the walk below, whose paths in a tuple at the root start with a dot (`.0`). */
const pathOf = (walked: string) => (walked.startsWith(".") ? walked.slice(1) : walked);

/** Whether the walk below takes `value` as a default of `prop`. */
const isValueOf = (prop: TAtscriptAnnotatedType, value: unknown): boolean =>
  prop.validator({ unknownProps: "ignore" }).validate(value, true);

function parseStaticDefault(raw: unknown, prop: TAtscriptAnnotatedType): unknown {
  if (typeof raw !== "string") return raw;
  // A text value is kept as written (a decimal's `"12.50"` stays `"12.50"`).
  if (prop.type.kind === "" && prop.type.designType === "string") return raw;
  if (isExactNumberText(prop)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Value resolver function type — created once per form, reused across calls. `built`: the new
 * data so far, when a function that threw without it is asked again.
 */
export type TFormValueResolver = (
  prop: TAtscriptAnnotatedType,
  path: string,
  built?: Record<string, unknown>,
) => unknown;

/** Cached default resolver — reused when no resolver is provided. */
const defaultValueResolver: TFormValueResolver = createFormValueResolver();

/**
 * What `createFormData` starts the fields with: `@ui.form.fn.value`, else `@meta.default`.
 * `data`: what the functions read, the form's data for a value added to it. Left out, for a new
 * form, there is none, and a function that throws for that is asked again with the new data.
 */
export function createFormValueResolver(
  data?: Record<string, unknown>,
  context: Record<string, unknown> = {},
): TFormValueResolver {
  return (prop, _path, built = {}) => {
    return resolveFieldProp(
      prop,
      UI_FORM_FN_VALUE,
      META_DEFAULT,
      { v: undefined, data: data ?? built, context, entry: undefined },
      { transform: (raw) => parseStaticDefault(raw, prop) },
    );
  };
}

/**
 * Type-appropriate "defined-but-empty" fallback for primitive design types
 * whose structural default in atscript's `finalDefault` table is
 * `undefined`. Without this, `createFormData` on an optional `decimal`
 * field (or any other primitive missed by atscript's table) returns
 * `undefined` — but `createFormData` is called from "explicit add"
 * contexts (optional-toggle, array-add, tuple-pad, union-pick) where the
 * caller's intent is "give me a value the renderer can edit", not "no
 * value yet". Returning `undefined` leaves the empty-state placeholder
 * stuck in AsFieldShell.
 *
 * `decimal → "0"` mirrors the `number → 0` default — the atscript runtime
 * validator rejects `""` for decimal fields, so committing the
 * canonical zero is the only init that survives a submit-without-edit.
 * `useAsDecimal` pads the display to the field's effective scale, so the
 * user sees `0.00` / `0.000` per the `@db.column.precision` annotation.
 * `long → "0"` likewise (its value is integer text).
 */
function primitiveInitFallback(prop: TAtscriptAnnotatedType): unknown {
  return isExactNumberText(prop) ? "0" : undefined;
}

/**
 * Tells the console which field's `@ui.form.fn.value` threw.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function logValueError(error: unknown, path: string): void {
  console.error(`[atscript-ui] The @ui.form.fn.value of the field "${path}" threw.`, error);
}

export function createFormData<T extends TAtscriptAnnotatedType>(
  type: T,
  resolver?: TFormValueResolver,
  opts?: {
    /**
     * `type` is a value a form adds — an array item, a tuple position, a
     * union variant switched to: a number or a string it renders as a date or
     * time input starts unset, as such a property does.
     */
    added?: boolean;
    /**
     * Gets what the `@ui.form.fn.value` of the field at `path` threw, once per field; the field
     * starts unset. Default: the console.
     *
     * @internal Shared with `@atscript/ui-core`.
     */
    onError?: (error: unknown, path: string, prop: TAtscriptAnnotatedType) => void;
  },
): { value: TAtscriptDataType<T> } {
  const resolve = resolver ?? defaultValueResolver;
  // Properties that start empty unless they have a default — unset, or `null`
  // when a required one's type takes it (`T | null`): a scalar
  // the form renders as a value-help picker (the structural `0` / `""` is
  // never a valid key; a union-typed field is no picker) and a number or a
  // string it renders as a date or time input ({@link isDateInput}). Unset: a
  // field a new record leaves to the database (`@db.default*`), as a create
  // form does; not below a tuple or a union of several types, where it fills
  // none. Only a named property of an object built here — not an array item
  // or `type` itself (an optional field switched on keeps its value) — an
  // `added` date input, and a date input at a position of a tuple built here
  // (unset, the position stays: the tuple keeps its length).
  const startEmpty = new Map<string, { prop: TAtscriptAnnotatedType; empty: null | undefined }>();
  if (opts?.added && isDateInput(type)) startEmpty.set("", { prop: type, empty: undefined });
  const unset: string[] = [];
  // What threw, by path.
  const failed = new Map<string, { prop: TAtscriptAnnotatedType; error: unknown }>();
  // Paths of the tuples and unions of several types built here.
  const ambiguous: string[] = [];
  const filledAt = (path: string) =>
    !ambiguous.some((a) => a === "" || path === a || path.startsWith(`${a}.`));
  let value = createDataFromAnnotatedType(type, {
    mode: (prop, path) => {
      const kind = prop.type.kind;
      let resolved: unknown;
      try {
        resolved = resolve(prop, path);
      } catch (error) {
        if (!hasFieldMeta(prop, UI_FORM_FN_VALUE)) throw error;
        // Not of a value that stays unset anyway.
        if (unset.some((p) => path === p || path.startsWith(`${p}.`))) return undefined;
        failed.set(path, { prop, error });
        // `type` itself has to be there, a scalar aside that a form adds.
        if (path || (opts?.added && kind === "")) unset.push(path);
      }
      if (resolved !== undefined) return resolved;
      const start = startEmpty.get(path);
      if (start?.prop === prop) {
        if (start.empty === null) return null;
        unset.push(path);
      } else if (kind === "object") {
        const filled = filledAt(path);
        for (const [key, child] of (prop.type as TAtscriptTypeObject).props) {
          const childPath = joinPath(path, key);
          // An insert never sets it (`@db.writable.update`): unset, its default too.
          if (filled && unwritable(child, "create")) {
            unset.push(childPath);
            continue;
          }
          const leftOut = filled && isDbDefaulted(child);
          if (leftOut || isValueHelpPicker(child) || isDateInput(child)) {
            const empty = !leftOut && !child.optional && takesEmpty(child, null) ? null : undefined;
            startEmpty.set(childPath, { prop: child, empty });
          }
        }
      } else if (kind === "tuple") {
        ambiguous.push(path);
        // A position's path as the walk builds it: `${path}.${i}` (`.0` at the root).
        (prop.type as TAtscriptTypeComplex).items.forEach((item, i) => {
          if (!isDateInput(item)) return;
          const empty = takesEmpty(item, null) ? null : undefined;
          startEmpty.set(`${path}.${i}`, { prop: item, empty });
        });
      } else if (kind === "union" && soleValueMember(prop) === undefined) {
        ambiguous.push(path);
      }
      return undefined;
    },
  });
  // Backfill primitive design types that atscript's `finalDefault` leaves
  // as `undefined` (notably `decimal`). Form-level callers explicitly want
  // a defined-but-empty value — `createFormData` is the "make this exist"
  // boundary, not the "fill if available" one (that's still the resolver).
  if (value === undefined) {
    value = primitiveInitFallback(type);
  }
  const data = { value: value as TAtscriptDataType<T> };
  // Unset: an object's property is removed, a tuple's position holds `undefined`.
  for (const walked of unset) {
    const path = pathOf(walked);
    const parent = getByPath(data, path.slice(0, Math.max(path.lastIndexOf("."), 0)));
    if (Array.isArray(parent)) setByPath(data, path, undefined);
    else deleteByPath(data, path);
  }
  // Those that threw, now that there is data to read: again while one of them got its value, as
  // the next may read that one.
  for (let left = 0; left !== failed.size;) {
    left = failed.size;
    for (const [path, failure] of failed) {
      const { prop } = failure;
      try {
        const resolved = resolve(prop, path, data.value as Record<string, unknown>);
        failed.delete(path);
        if (resolved !== undefined && isValueOf(prop, resolved)) {
          setByPath(data, pathOf(path), resolved);
        }
      } catch (error) {
        failure.error = error;
      }
    }
  }
  const tell = opts?.onError ?? logValueError;
  for (const [path, { prop, error }] of failed) tell(error, pathOf(path), prop);
  return data;
}

// ── Union variant detection ─────────────────────────────────

// Lazily-cached validators keyed by variant type identity.
const variantValidatorCache = new WeakMap<
  TAtscriptAnnotatedType,
  ReturnType<TAtscriptAnnotatedType["validator"]>
>();

function getVariantValidator(variant: FormUnionVariant) {
  let v = variantValidatorCache.get(variant.type);
  if (!v) {
    v = variant.type.validator();
    variantValidatorCache.set(variant.type, v);
  }
  return v;
}

// Keyed by the array identity that `buildUnionVariants` produces — stable for
// the form-def's lifetime, so per-array caching is safe.
const variantsDiscriminatorCache = new WeakMap<FormUnionVariant[], TUnionDiscriminator | null>();

function getVariantsDiscriminator(variants: FormUnionVariant[]): TUnionDiscriminator | null {
  let cached = variantsDiscriminatorCache.get(variants);
  if (cached === undefined) {
    cached = detectDiscriminator(variants.map((v) => v.type));
    variantsDiscriminatorCache.set(variants, cached);
  }
  return cached;
}

// The variant a form chose for a union value it built ({@link markUnionVariant}):
// a hidden own property, so it reads through a reactive proxy and stays out of
// the value's keys (JSON, diff, validation).
const CHOSEN_VARIANT = Symbol("atscript-ui.chosen-variant");

/**
 * Records that `value`, an object or array the form built for a union, holds
 * variant `index` — the variant the user added or switched to. Its shape alone
 * may not show it: a new value leaves dates and pickers unset (`{}`, a tuple
 * `[undefined, undefined]`). {@link detectUnionVariant} reads it first, also
 * through a reactive proxy. A copy of the value (a clone, a stored row) carries
 * no mark: it is read off its shape again.
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function markUnionVariant(value: unknown, index: number): void {
  if (value !== null && typeof value === "object" && Object.isExtensible(value)) {
    Object.defineProperty(value, CHOSEN_VARIANT, { value: index, configurable: true });
  }
}

export function detectUnionVariant(value: unknown, variants: FormUnionVariant[]): number {
  if (variants.length <= 1) return 0;
  const chosen =
    value !== null && typeof value === "object"
      ? (value as Record<symbol, unknown>)[CHOSEN_VARIANT]
      : undefined;
  if (typeof chosen === "number" && chosen < variants.length) return chosen;

  const disc = getVariantsDiscriminator(variants);
  if (disc && value !== null && typeof value === "object") {
    const tag = (value as Record<string, unknown>)[disc.propertyName];
    // `String(undefined) === 'undefined'` and won't match any literal key —
    // safe to forward without a guard; fall through to validator on miss.
    // Only read OWN keys: a tag equal to an `Object.prototype` member name
    // (`'constructor'`, `'toString'`, …) would otherwise resolve a prototype
    // function and be returned as a bogus variant index.
    const key = String(tag);
    if (Object.prototype.hasOwnProperty.call(disc.indexMapping, key)) {
      const idx = disc.indexMapping[key];
      if (idx !== undefined) return idx;
    }
  }

  for (let i = 0; i < variants.length; i++) {
    try {
      if (getVariantValidator(variants[i]!).validate(value, true)) return i;
    } catch {}
  }

  return 0;
}

// ── Fields along a data path ────────────────────────────────

/**
 * The fields `def` renders along `path`, a data path of the form, outermost
 * first, each with its own path (the form's root field left out): an object's
 * field, an array's item at an index, a tuple's position, and below a union the
 * fields of the variant its value in `data` (the `{ value }` container) holds.
 * Ends where `def` has no field for the rest of the path: the last field is the
 * one at `path`, or the closest above it.
 */
export function fieldsAlongPath(
  def: FormDef,
  path: string,
  data: Record<string, unknown>,
): { field: FormFieldDef; path: string }[] {
  const along: { field: FormFieldDef; path: string }[] = [];
  // `rest`: the path below `field`, which sits at `at`.
  const below = (field: FormFieldDef, at: string, rest: string): void => {
    if (!rest) return;
    if (isObjectField(field)) return among(field.objectDef.fields, at, rest);
    if (isUnionField(field)) {
      const v = field.unionVariants[detectUnionVariant(getByPath(data, at), field.unionVariants)];
      if (v?.def) return among(v.def.fields, at, rest);
      if (v?.itemField) below(v.itemField, at, rest);
      return;
    }
    const dot = rest.indexOf(".");
    const index = dot < 0 ? rest : rest.slice(0, dot);
    if (!INDEX_RE.test(index)) return;
    const item = isArrayField(field)
      ? field.itemField
      : isTupleField(field)
        ? field.itemFields[Number(index)]
        : undefined;
    if (!item) return;
    const itemAt = joinPath(at, index);
    along.push({ field: item, path: itemAt });
    below(item, itemAt, dot < 0 ? "" : rest.slice(dot + 1));
  };
  // The one of `fields` (paths below `at`; dotted for an object rendered inline) holding `rest`.
  const among = (fields: FormFieldDef[], at: string, rest: string): void => {
    const field = fields.find((f) => f.path && (rest === f.path || rest.startsWith(`${f.path}.`)));
    if (!field) return;
    const fieldAt = joinPath(at, field.path);
    along.push({ field, path: fieldAt });
    below(field, fieldAt, rest.slice(field.path.length + 1));
  };
  below(def.rootField, "", path);
  return along;
}
