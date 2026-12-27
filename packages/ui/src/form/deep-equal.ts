import { compareExact } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { isExactNumberText } from "../shared/exact-number";
import { soleValueMember } from "./db-column";

// Not in `diff.ts`: a table compares with it, and would load all of the diff of a form.

/**
 * Structural deep equality (order-sensitive for arrays). `NaN` equals `NaN`
 * (revert-aware for NaN scalars) while `0` / `-0` stay equal (matches DB
 * intent — `===` treats them equal, only NaN is special-cased).
 *
 * Unset is one value: `null`, `undefined` and an absent object prop are equal
 * at any depth — a field loaded as `null` (SQL `NULL`) that the form holds as
 * `undefined`, or an optional prop emptied to `undefined` in an array row, is
 * unchanged. The patch cannot tell them apart either: it sends a cleared value
 * as `null`.
 *
 * `type`, the annotated type of `a` and `b`, makes the comparison follow it:
 * a `decimal` or `long` value — also as `T | null`, and at any
 * depth of an object, array or tuple — is equal by value, so `"36"`, `"36.00"`
 * and `36` are one value; text that is no number compares as text. Every other
 * type, a union of several types, and a call without `type` compare strictly:
 * `"36"` and `"36.00"` in a `string` field differ.
 *
 * The single comparator shared across the form engine — the diff and conflict
 * detection ({@link buildFormRebase}) — never reimplement equality elsewhere.
 */
export function deepEqual(a: unknown, b: unknown, type?: TAtscriptAnnotatedType): boolean {
  return equal(a, b, false, type);
}

/**
 * Whether the form's `after` leaves the stored `before` unchanged: {@link deepEqual},
 * and a value stored unset (`null` / `undefined` / absent) that now holds `""` is
 * unchanged too, at any depth — a field the user typed into and emptied again, an
 * optional text emptied on an edit form (business mode), a field switched on and
 * left empty. Asymmetric: a stored `""` that is now unset is a change.
 */
export function sameStored(
  before: unknown,
  after: unknown,
  type?: TAtscriptAnnotatedType,
): boolean {
  return equal(before, after, true, type);
}

/** {@link deepEqual}; with `emptyText`, also `b === ""` over an unset `a` ({@link sameStored}). */
function equal(a: unknown, b: unknown, emptyText: boolean, type?: TAtscriptAnnotatedType): boolean {
  if (a === b) return true;
  const aUnset = a === null || a === undefined;
  if (aUnset || b === null || b === undefined) {
    return aUnset && (b === null || b === undefined || (emptyText && b === ""));
  }
  // The values' own type: a `T | null` holds its one value member.
  const own = type && (soleValueMember(type) ?? type);
  // An exact number is its value, not its text: "36" and "36.00" are one.
  if (isExactNumberText(own) && compareExact(a, b) === 0) return true;
  // NaN: `===` is false but a value reverted to a NaN baseline is unchanged.
  if (typeof a === "number" && typeof b === "number") return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== "object" || typeof b !== "object") return false;

  const node = own?.type;
  const aIsArr = Array.isArray(a);
  const bIsArr = Array.isArray(b);
  if (aIsArr !== bIsArr) return false;
  if (aIsArr && bIsArr) {
    if (a.length !== b.length) return false;
    const of = node?.kind === "array" ? node.of : undefined;
    const items = node?.kind === "tuple" ? node.items : undefined;
    for (let i = 0; i < a.length; i++) {
      if (!equal(a[i], b[i], emptyText, of ?? items?.[i])) return false;
    }
    return true;
  }

  const props = node?.kind === "object" ? node.props : undefined;
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  // An absent prop reads as `undefined`, so it equals one that is unset.
  for (const k of Object.keys(ao)) {
    const bk = Object.hasOwn(bo, k) ? bo[k] : undefined;
    if (!equal(ao[k], bk, emptyText, props?.get(k))) return false;
  }
  for (const k of Object.keys(bo)) {
    if (!Object.hasOwn(ao, k) && !equal(undefined, bo[k], emptyText)) return false;
  }
  return true;
}
