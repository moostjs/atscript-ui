import { isDefaultedOnInsert, isServerStampedOnUpdate, writableIn } from "@atscript/db/validator";
import type { TAtscriptAnnotatedType, TAtscriptTypeComplex } from "@atscript/typescript/utils";
import { DB_COLUMN_VERSION } from "../shared/annotation-keys";
import { isEmptyMember } from "../value-help/extract-literals";

/**
 * The one non-`null` / `undefined` member of a (nested) union, if there is exactly one.
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function soleValueMember(prop: TAtscriptAnnotatedType): TAtscriptAnnotatedType | undefined {
  if (prop.type.kind !== "union") return undefined;
  const members = new Set<TAtscriptAnnotatedType>();
  const visit = (t: TAtscriptAnnotatedType): void => {
    if (t.type.kind === "union") {
      for (const item of (t.type as TAtscriptTypeComplex).items) visit(item);
    } else if (!isEmptyMember(t)) {
      members.add(t);
    }
  };
  visit(prop);
  return members.size === 1 ? members.values().next().value : undefined;
}

/**
 * Whether `test` holds for the column annotations of a field, read as
 * `@atscript/db` reads them: the prop's own, or those of the one value member
 * of `T | null` — unless the prop references another field, whose union keeps
 * them.
 */
export function columnHas(
  prop: TAtscriptAnnotatedType,
  test: (metadata: TAtscriptAnnotatedType["metadata"]) => boolean,
): boolean {
  if (test(prop.metadata)) return true;
  const member = prop.ref?.field ? undefined : soleValueMember(prop);
  return member !== undefined && test(member.metadata);
}

/**
 * Whether the database fills the field when an insert leaves it out: its column
 * has a `@db.default*` (`@atscript/db`'s own insert rule), or is the row's
 * version, which starts at 0 or is issued by the store — see
 * `CreateFormDefOptions.mode`.
 */
export function isDbDefaulted(prop: TAtscriptAnnotatedType): boolean {
  return prop.metadata.has(DB_COLUMN_VERSION) || columnHas(prop, isDefaultedOnInsert);
}

/**
 * Whether a `write` may not set the field (see `CreateFormDefOptions.mode`):
 * on an insert (`"create"`) a `@db.writable.update` one; on an update
 * (`"edit"`) a `@db.writable.create` one or an update-stamped one, read as
 * {@link columnHas} reads it. `undefined` (below a tuple or a union of several
 * types) and `"none"` (below a server-owned field): none.
 */
export function unwritable(
  prop: TAtscriptAnnotatedType,
  write: "create" | "edit" | "none" | undefined,
): boolean {
  if (write === "create") return !writableIn(prop.metadata, "insert");
  return (
    write === "edit" &&
    (!writableIn(prop.metadata, "update") || columnHas(prop, isServerStampedOnUpdate))
  );
}
