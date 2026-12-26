import { DEV, type FormFieldDef } from "@atscript/ui";
import type { FieldScope, FormHandle } from "@atscript/ui-core/form";
import type { MaybeRefOrGetter } from "vue";
import { useScopeAt, type PositionOption } from "./field-position";
import { followField, givenField, useFormContext } from "./use-form-context";

interface InsideField<F extends FormFieldDef> {
  form: FormHandle;
  /** The position of the fields inside the field. */
  scope: FieldScope;
  field: () => F;
}

/** What a composable for a field that holds others works with. */
export function useInsideField<F extends FormFieldDef>(
  caller: string,
  source: MaybeRefOrGetter<FormFieldDef>,
  isKind: (field: FormFieldDef) => field is F,
  { position }: PositionOption = {},
): InsideField<F> {
  const { form } = useFormContext(caller);
  const scope = useScopeAt(position);
  const field = followField(source);
  const now = givenField(field(), caller);
  if (!isKind(now)) {
    throw new Error(
      `[atscript-ui] ${caller} does not take the field "${now.path}" of the type "${now.type}".`,
    );
  }
  if (DEV) sayWhenElsewhere(caller, now.path, scope.path.value);
  return { form, scope, field: field as () => F };
}

/** In development: an error when the position is certainly not that of the field at `path`. */
export function sayWhenElsewhere(caller: string, path: string, at: string): void {
  // A row's variant and the form's own object have no path of their own to compare.
  if (!path || at === path || at.endsWith(`.${path}`)) return;
  console.error(
    `[atscript-ui] ${caller} needs the position of the field "${path}", and is at "${at}", so its values go to ` +
      "the wrong place. Give it the one of the field: `const { position } = useAsField(field)`, " +
      "then `{ position }` as its option.",
  );
}
