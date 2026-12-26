import { isRelatedRow, type FormFieldDef, type FormObjectFieldDef } from "@atscript/ui";
import { computed, ref, toRaw, type ComputedRef, type Ref } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked } from "./field-access";

export interface UseAsOptionalFieldReturn {
  /**
   * Whether the field can be switched on and off: it is declared optional, and
   * is no related row (`@db.rel.to`) of a stored record (`mode: "edit"`), which
   * the database neither adds nor removes with the record.
   */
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
   * nothing for a field that is not {@link optional}, nor inside a disabled or
   * read-only structured field (as `useAsArray`).
   */
  toggle: (enabled: boolean) => void;
}

/** An optional field's switch. */
export interface OptionalField extends UseAsOptionalFieldReturn {
  /** The field is a related row of a stored record: it is there or not, whatever the user does. */
  given: boolean;
  /** The field is switched on and has no value yet: its empty input shows. */
  switchedOn: Ref<boolean>;
  /** Emptied, an optional field is unset. Its input stays while the user is in it. */
  stay: () => void;
}

/** {@link OptionalField.switchedOn} by the `model` of a rendered field, for the union it may hold. */
const switches = new WeakMap<object, Ref<boolean>>();

export const switchOf = (model: object | undefined): Ref<boolean> | undefined =>
  model && switches.get(toRaw(model));

export function noteSwitch(model: object, { switchedOn }: OptionalField): void {
  switches.set(model, switchedOn);
}

/**
 * Whether the record has a related row at `field` that was not loaded with it: its foreign key has
 * a value. The form knows nothing of the row then, and shows nothing. `valueAt` reads beside the
 * field, by `path`.
 */
export function isUnloadedRow(field: FormFieldDef, valueAt: (path: string) => unknown): boolean {
  const { keyPaths } = field as Partial<FormObjectFieldDef>;
  if (!keyPaths?.length || valueAt(field.path) != null) return false;
  return keyPaths.every((path) => ![undefined, null, ""].includes(valueAt(path) as string));
}

/** Switches the optional `field` at `scope` on (its empty value) and off. */
export function createOptionalField(
  form: FormHandle,
  scope: FieldScope,
  field: FormFieldDef,
): OptionalField {
  const { buildPath, getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);
  const given = form.optional.edit.value && isRelatedRow(field);
  const optional = !given && (field.prop.optional ?? false);

  const switchedOn = ref(false);
  const enabled = computed(() => getByPath(buildPath(field.path)) != null || switchedOn.value);

  function toggle(on: boolean) {
    if (!optional || locked.value) return;
    const path = buildPath(field.path);
    const value = on ? emptyValueOf(field.prop, path) : undefined;
    switchedOn.value = on && value === undefined;
    // Without a value nothing changes yet: a stored `null` stays.
    if (switchedOn.value && getByPath(path) == null) return;
    setByPath(path, value);
    form.change("update", path, getByPath(path));
  }

  function stay() {
    if (optional) switchedOn.value = true;
  }

  return { optional, given, enabled, switchedOn, stay, toggle };
}

/** Whether the focus is in an input, also in one of a custom element: not in a button such as "×". */
export function isInInput(): boolean {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return !!element?.matches("input, select, textarea, [contenteditable]");
}
