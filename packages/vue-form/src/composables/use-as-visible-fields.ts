import type { FormFieldDef } from "@atscript/ui";
import { createVisibleFields } from "@atscript/ui-core/form";
import type { ComputedRef, MaybeRefOrGetter } from "vue";
import { useScopeAt, type PositionOption } from "./field-position";
import { useFormContext } from "./use-form-context";

/**
 * Partition a field list down to the currently visible fields, with
 * AsField's exact hidden semantics: static `@ui.form.hidden` presence
 * hides unconditionally; `@ui.form.fn.hidden` is resolved against the
 * field's live fn scope. Subscribes to form data only when some field
 * actually carries a `fn.hidden` key (via `resolveProp`'s presence gate).
 *
 * `position`: that of the field they are in, in the component that calls `useAsField` for it.
 */
export function useAsVisibleFields(
  fields: MaybeRefOrGetter<FormFieldDef[] | undefined>,
  { position }: PositionOption = {},
): ComputedRef<FormFieldDef[]> {
  const { form } = useFormContext("useAsVisibleFields");
  return createVisibleFields(form, useScopeAt(position), fields);
}
