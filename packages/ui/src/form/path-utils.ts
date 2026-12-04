import type {
  TAtscriptAnnotatedType,
  TAtscriptDataType,
  TAtscriptTypeObject,
  TUnionDiscriminator,
} from "@atscript/typescript/utils";
import { createDataFromAnnotatedType, detectDiscriminator } from "@atscript/typescript/utils";
import type { FormUnionVariant } from "./types";
import { META_DEFAULT, UI_FORM_FN_VALUE } from "../shared/annotation-keys";
import { resolveFieldProp } from "../shared/field-resolver";
import { isExactNumberText } from "../shared/exact-number";
import { isValueHelpPicker } from "../value-help/extract-ref";
import { isDbDefaulted, soleValueMember, unwritable } from "./db-column";
import { isNumberDateInput } from "./field-type";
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

/** Value resolver function type — created once per form, reused across calls. */
export type TFormValueResolver = (prop: TAtscriptAnnotatedType, path: string) => unknown;

/** Cached default resolver — reused when no resolver is provided. */
const defaultValueResolver: TFormValueResolver = createFormValueResolver();

export function createFormValueResolver(
  data: Record<string, unknown> = {},
  context: Record<string, unknown> = {},
): TFormValueResolver {
  return (prop, _path) => {
    return resolveFieldProp(
      prop,
      UI_FORM_FN_VALUE,
      META_DEFAULT,
      { v: undefined, data, context, entry: undefined },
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
 * validator (≥ 0.1.54) rejects `""` for decimal fields, so committing the
 * canonical zero is the only init that survives a submit-without-edit.
 * `useAsDecimal` pads the display to the field's effective scale, so the
 * user sees `0.00` / `0.000` per the `@db.column.precision` annotation.
 * `long → "0"` likewise (its value is integer text; since 0.1.205).
 */
function primitiveInitFallback(prop: TAtscriptAnnotatedType): unknown {
  return isExactNumberText(prop) ? "0" : undefined;
}

export function createFormData<T extends TAtscriptAnnotatedType>(
  type: T,
  resolver?: TFormValueResolver,
  opts?: {
    /**
     * `type` is a value a form adds — an array item, a tuple position, a
     * union variant switched to: a number it renders as a date or time input
     * starts unset, as such a property does. Since 0.1.209.
     */
    added?: boolean;
  },
): { value: TAtscriptDataType<T> } {
  const resolve = resolver ?? defaultValueResolver;
  // Properties that start empty unless they have a default — unset, or `null`
  // when a required one's type takes it (`T | null`; since 0.1.209): a scalar
  // the form renders as a value-help picker (the structural `0` / `""` is
  // never a valid key; a union-typed field is no picker) and a number it
  // renders as a date or time input ({@link isNumberDateInput}). Unset: a
  // field a new record leaves to the database (`@db.default*`), as a create
  // form does; not below a tuple or a union of several types, where it fills
  // none. Only a named property of an object built here — not an array item,
  // a tuple position or `type` itself (an optional field switched on keeps its
  // value) — and an `added` date input.
  const startEmpty = new Map<string, { prop: TAtscriptAnnotatedType; empty: null | undefined }>();
  if (opts?.added && isNumberDateInput(type)) startEmpty.set("", { prop: type, empty: undefined });
  const unset: string[] = [];
  // Paths of the tuples and unions of several types built here.
  const ambiguous: string[] = [];
  const filledAt = (path: string) =>
    !ambiguous.some((a) => a === "" || path === a || path.startsWith(`${a}.`));
  let value = createDataFromAnnotatedType(type, {
    mode: (prop, path) => {
      const resolved = resolve(prop, path);
      if (resolved !== undefined) return resolved;
      const kind = prop.type.kind;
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
          if (leftOut || isValueHelpPicker(child) || isNumberDateInput(child)) {
            const empty = !leftOut && !child.optional && takesEmpty(child, null) ? null : undefined;
            startEmpty.set(childPath, { prop: child, empty });
          }
        }
      } else if (kind === "tuple" || (kind === "union" && soleValueMember(prop) === undefined)) {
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
  for (const path of unset) deleteByPath(data, path);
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

export function detectUnionVariant(value: unknown, variants: FormUnionVariant[]): number {
  if (variants.length <= 1) return 0;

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
