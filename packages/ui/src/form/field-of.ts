import type { FormDef, FormFieldDef } from "./types";

/** Nothing is named below these: a list or a date is one value. */
type OneValue =
  | string
  | number
  | boolean
  | bigint
  | symbol
  | null
  | undefined
  | Date
  | readonly unknown[]
  | ((...args: never[]) => unknown);

/**
 * The paths of the fields of a type, as {@link fieldOf} and the column maps of a table take them:
 * `"address" | "address.city"`. Any text where the type of the data is not known.
 *
 * Three levels are checked and offered by the editor, what is below them is any text: a type that
 * contains itself has no end.
 */
export type FieldPathOf<TData, Above extends 0[] = []> = unknown extends TData
  ? string
  : TData extends OneValue
    ? never
    : Above["length"] extends 3
      ? string
      : {
          [K in keyof TData & string]-?:
            | K
            | `${K}.${FieldPathOf<NonNullable<TData[K]>, [...Above, 0]>}`;
        }[keyof TData & string];

/** The type of the value at a path; `unknown` where the types do not say it. */
export type FieldValueAt<TData, P extends string> = unknown extends TData
  ? unknown
  : [ValueInBranches<TData, P>] extends [never]
    ? unknown
    : ValueInBranches<TData, P>;

/** Of a union: the value in each branch that has the path. */
type ValueInBranches<TData, P extends string> = TData extends unknown
  ? P extends keyof TData
    ? Exclude<TData[P], undefined>
    : P extends `${infer K}.${infer Rest}`
      ? K extends keyof TData
        ? FieldValueAt<NonNullable<TData[K]>, Rest>
        : never
      : never
  : never;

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
