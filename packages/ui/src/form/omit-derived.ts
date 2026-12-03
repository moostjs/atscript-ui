import { isPlainObject } from "./path-utils";
import { omitSkippedNavFields } from "./skipped-nav";
import type { FormDef } from "./types";

/**
 * What a form sends of its data `value` (the unwrapped domain data of `def`'s
 * type, normalized) — `<AsForm>`'s submit data and an action's: without the
 * navigation fields the form leaves out ({@link omitSkippedNavFields}) and the
 * fields the server owns ({@link omitDerivedFields}). Since 0.1.208.
 */
export function formPayload<T>(def: FormDef, value: T): T {
  return omitDerivedFields(def, omitSkippedNavFields(def, value));
}

/**
 * Form data `value` (the unwrapped domain data of `def`'s type) without the
 * fields the server owns — the root fields `createFormDef` marked `derived`: a
 * served field `/meta` marks `readOnly`, a writable view's own field, a
 * computed one, an edit form's update stamp. A create or update payload never
 * carries them (the server would drop the keys); a field the form writes
 * itself (a pick's fill target) is no `derived` field and stays. Root fields
 * only, a dotted leaf of an object rendered inline included: `readOnly` fields
 * are top-level. A copy when it removes something (only the objects on a
 * removed path are copied), else `value` itself. Since 0.1.205.
 */
export function omitDerivedFields<T>(def: FormDef, value: T): T {
  if (!isPlainObject(value)) return value;
  let out: Record<string, unknown> = value;
  for (const f of def.fields) {
    if (f.derived && f.path !== "") out = without(out, f.path.split("."), 0);
  }
  return out as T;
}

/** `obj` without the value at `keys` (from `i`), copying only the objects on that path. */
function without(obj: Record<string, unknown>, keys: string[], i: number): Record<string, unknown> {
  const key = keys[i]!;
  const v = obj[key];
  if (v === undefined) return obj;
  if (i < keys.length - 1) {
    if (!isPlainObject(v)) return obj;
    const inner = without(v, keys, i + 1);
    return inner === v ? obj : { ...obj, [key]: inner };
  }
  const rest = { ...obj };
  delete rest[key];
  return rest;
}
