import type { FormDef, FormFieldDef } from "./types";

/** What {@link fieldOf} takes as a path; any text where the type of the data is not known. */
export type FieldPathOf<TData> = unknown extends TData
  ? string
  : (keyof TData & string) | `${keyof TData & string}.${string}`;

/** The type of the value at a path; `unknown` where the types do not say it. */
export type FieldValueAt<TData, P extends string> = unknown extends TData
  ? unknown
  : P extends keyof TData
    ? Exclude<TData[P], undefined>
    : P extends `${infer K}.${infer Rest}`
      ? K extends keyof TData
        ? FieldValueAt<Exclude<TData[K], null | undefined>, Rest>
        : unknown
      : unknown;

/**
 * A field of a form's definition, to lay out a form by hand: `fieldOf(def, "title")`. It knows the
 * type of its value, and a name the type does not have is a type error.
 *
 * `path` is `field.path`: `"address.city"` for a field of an object without a section of its own.
 * For a field without data (a `ui.action`), which the type does not have, take the def as a plain
 * one: `fieldOf(def as FormDef, "help")`.
 */
export function fieldOf<TData, P extends FieldPathOf<TData>>(
  def: FormDef<TData>,
  path: P,
): FormFieldDef<FieldValueAt<TData, P>> {
  const field = def.fields.find((candidate) => candidate.path === path);
  if (!field) {
    const known = def.fields.map((candidate) => `"${candidate.path}"`).join(", ");
    throw new Error(
      `[atscript-ui] fieldOf: the form has no field "${path}", only ${known || "a single value"}.`,
    );
  }
  return field as FormFieldDef<FieldValueAt<TData, P>>;
}
