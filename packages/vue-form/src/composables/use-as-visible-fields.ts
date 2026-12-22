import type { FormFieldDef } from "@atscript/ui";
import { createVisibleFields } from "@atscript/ui-core/form";
import type { ComputedRef, MaybeRefOrGetter } from "vue";
import { useFormContext } from "./use-form-context";

/**
 * Partition a field list down to the currently visible fields, with
 * AsField's exact hidden semantics: static `@ui.form.hidden` presence
 * hides unconditionally; `@ui.form.fn.hidden` is resolved against the
 * field's live fn scope. Subscribes to form data only when some field
 * actually carries a `fn.hidden` key (via `resolveProp`'s presence gate).
 */
export function useAsVisibleFields(
  fields: MaybeRefOrGetter<FormFieldDef[] | undefined>,
): ComputedRef<FormFieldDef[]> {
  const { form, scope } = useFormContext("useAsVisibleFields");
  return createVisibleFields(form, scope, fields);
}
