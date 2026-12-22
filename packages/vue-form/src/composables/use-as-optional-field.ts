import type { FormFieldDef } from "@atscript/ui";
import { computed, type ComputedRef } from "vue";
import { isLocked, useFormContext } from "./use-form-context";

export interface UseAsOptionalFieldReturn {
  /** Whether the field is declared optional in its atscript type. */
  optional: boolean;
  /** Whether the optional field currently holds a value (`!= null`). */
  enabled: ComputedRef<boolean>;
  /**
   * Enable (initialize with annotated defaults, like AsField's optional
   * toggle) or disable (clear to `undefined`) the field. Emits the
   * blur-committed `update` change for the field's absolute path. Does
   * nothing inside a disabled or read-only structured field (as `useAsArray`).
   */
  toggle: (enabled: boolean) => void;
}

/**
 * Optional-field enable/clear for custom container renderers — the same
 * behavior AsField wires onto `onToggleOptional`, usable without mounting
 * `<AsField>` for the field.
 */
export function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn {
  const { form, scope, buildPath, getByPath, setByPath, emptyValueOf } =
    useFormContext("useAsOptionalField");
  const handleChange = form.change;
  const locked = isLocked(scope);

  const enabled = computed(() => getByPath(buildPath(field.path)) != null);

  function toggle(on: boolean) {
    if (locked.value) return;
    const path = buildPath(field.path);
    setByPath(path, on ? emptyValueOf(field.prop, true) : undefined);
    handleChange("update", path, getByPath(path));
  }

  return { optional: field.prop.optional ?? false, enabled, toggle };
}
