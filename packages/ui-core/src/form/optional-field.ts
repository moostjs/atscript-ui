import type { FormFieldDef } from "@atscript/ui";
import { computed, ref, toRaw, type ComputedRef, type Ref } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked } from "./field-access";

export interface UseAsOptionalFieldReturn {
  /** Whether the field is declared optional in its atscript type. */
  optional: boolean;
  /**
   * Whether the optional field currently holds a value (`!= null`), or was switched on and has
   * none yet: a number, a date or a reference starts empty.
   */
  enabled: ComputedRef<boolean>;
  /**
   * Enable (initialize with annotated defaults, like AsField's optional
   * toggle) or disable (clear to `undefined`) the field. Emits the
   * blur-committed `update` change for the field's absolute path. Does
   * nothing inside a disabled or read-only structured field (as `useAsArray`).
   */
  toggle: (enabled: boolean) => void;
}

/** An optional field's switch. */
export interface OptionalField extends UseAsOptionalFieldReturn {
  /** The field is switched on and has no value yet: its empty input shows. */
  switchedOn: Ref<boolean>;
}

/** {@link OptionalField.switchedOn} by the `model` of a rendered field, for the union it may hold. */
const switches = new WeakMap<object, Ref<boolean>>();

export const switchOf = (model: object | undefined): Ref<boolean> | undefined =>
  model && switches.get(toRaw(model));

export function noteSwitch(model: object, { switchedOn }: OptionalField): void {
  switches.set(model, switchedOn);
}

/** Switches the optional `field` at `scope` on (its empty value) and off. */
export function createOptionalField(
  form: FormHandle,
  scope: FieldScope,
  field: FormFieldDef,
): OptionalField {
  const { buildPath, getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);

  const switchedOn = ref(false);
  const enabled = computed(() => getByPath(buildPath(field.path)) != null || switchedOn.value);

  function toggle(on: boolean) {
    if (locked.value) return;
    const path = buildPath(field.path);
    const value = on ? emptyValueOf(field.prop, path) : undefined;
    switchedOn.value = on && value === undefined;
    // Without a value nothing changes yet: a stored `null` stays.
    if (switchedOn.value && getByPath(path) == null) return;
    setByPath(path, value);
    form.change("update", path, getByPath(path));
  }

  return { optional: field.prop.optional ?? false, enabled, switchedOn, toggle };
}
