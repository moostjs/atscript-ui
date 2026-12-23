import type { FormFieldDef } from "@atscript/ui";
import { computed, type ComputedRef } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked } from "./field-access";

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

/** Switches the optional `field` at `scope` on (its empty value) and off. */
export function createOptionalField(
  form: FormHandle,
  scope: FieldScope,
  field: FormFieldDef,
): UseAsOptionalFieldReturn {
  const { buildPath, getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);

  const enabled = computed(() => getByPath(buildPath(field.path)) != null);

  function toggle(on: boolean) {
    if (locked.value) return;
    const path = buildPath(field.path);
    setByPath(path, on ? emptyValueOf(field.prop, path, true) : undefined);
    form.change("update", path, getByPath(path));
  }

  return { optional: field.prop.optional ?? false, enabled, toggle };
}
