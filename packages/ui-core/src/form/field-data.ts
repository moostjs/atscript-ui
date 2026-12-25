import {
  amountPath,
  fieldAmount,
  getByPath,
  joinPath,
  parentPrefix,
  resolveMeasurement,
  setByPath,
  toMainUnit,
  valueLabelOf,
  type FormFieldDef,
  type TFormEntryOptions,
  type TOptionalMode,
} from "@atscript/ui";
import { computed, type ComputedRef } from "../reactivity";
import type { FieldScope, MaybeFormHandle } from "./context";
import type { TFormState } from "./types";

export interface UseAsDataReturn {
  /** Domain data (the unwrapped inner value of the form's `{ value }` container). */
  rootData: ComputedRef<unknown>;
  /** Read the value at an absolute dotted path inside the form. */
  getValueAt: (path: string) => ComputedRef<unknown>;
  /** Read a sibling field's value relative to the current `useAsPath()` prefix. */
  siblingValue: <T = unknown>(name: string) => ComputedRef<T | undefined>;
  /**
   * Write the value at an absolute dotted path inside the form (missing
   * containers are created: an array where the next segment is an index,
   * else an object; an empty form root too). The write is a committed edit:
   * change tracking sees it, the field at that path re-validates like one the
   * user changed, and `AsForm` reports a change of the type `"update"`. Outside a
   * form, a no-op.
   */
  setValueAt: (path: string, value: unknown) => void;
  /**
   * Write a sibling field's value, relative to the current `useAsPath()`
   * prefix — e.g. a custom picker filling the fields next to it. Same rules
   * as `setValueAt`.
   */
  setSibling: (name: string, value: unknown) => void;
  /**
   * The text `value` of `field` shows as (`TFormState.displayText`), with the
   * field's own `options` and its `@ui.valueLabel` sibling read next to it —
   * what `AsField` hands a control as `displayText`, for a custom control;
   * the form's own is the same.
   * Call it where the text shows: a dictionary text is read only then.
   * Outside a form, `""`.
   */
  displayText: (
    field: Pick<FormFieldDef, "path" | "prop" | "valueHelpInfo">,
    value: unknown,
    options?: readonly TFormEntryOptions[],
  ) => string;
  /**
   * The form's optional mode — `optionalMode` of `<AsForm>` or `useAsForm` —
   * `undefined` for the app-wide default — for a field you render without
   * `AsField`: `resolveOptionalMode(field, optionalMode.value)`. With
   * {@link edit}, what `emptiedValue` and `isFieldRequired` take. Outside a
   * form, `undefined`.
   */
  optionalMode: ComputedRef<TOptionalMode | undefined>;
  /** Whether the form edits a stored record (`FormDef.edit`); `false` outside a form. */
  edit: ComputedRef<boolean>;
}

/**
 * {@link UseAsDataReturn.displayText} over `formState`: the field's
 * `@ui.valueLabel` sibling is read through `read` (a data path below where the
 * field's def is rendered) — the one sibling read of a position's data
 * ({@link createFieldData}), a field and the form's own texts. `keyText`: how an amount
 * is written, for a field that knows it.
 */
export function fieldDisplayText(
  formState: TFormState,
  read: (path: string) => unknown,
  keyText: typeof amountText = amountText,
): UseAsDataReturn["displayText"] {
  return (field, value, options) => {
    const label = valueLabelOf(field.prop);
    const siblingText = label && {
      text: read(parentPrefix(field.path) + label.field),
      arrangement: label.arrangement,
    };
    return formState.displayText(field, value, {
      options,
      siblingText,
      keyText: keyText(field, value, read),
    });
  };
}

/** An amount stored in the smallest unit in the main one, as the inputs show it: `19.99`. */
function amountText(
  field: Pick<FormFieldDef, "path" | "prop" | "amountFrom">,
  value: unknown,
  read: (path: string) => unknown,
): string | undefined {
  const amount = fieldAmount(field);
  if (!amount.minor) return undefined;
  const { minorDigits } = resolveMeasurement(amount, amountPath(field, field.path), read);
  return minorDigits === undefined ? undefined : toMainUnit(value, minorDigits);
}

const EMPTY_DATA = computed<unknown>(() => undefined);
const NO_FORM_OPTIONAL = {
  mode: computed<TOptionalMode | undefined>(() => undefined),
  edit: computed(() => false),
};

/**
 * Reactive access to form data at any position of a form: readers
 * plus `setValueAt` / `setSibling` writers. Outside a form, all readers
 * return `undefined` and the writers do nothing.
 *
 * Call sites get a `ComputedRef` so they can compose it directly with
 * other reactive primitives without an extra `computed()` wrapper.
 */
export function createFieldData(form: MaybeFormHandle, scope: FieldScope): UseAsDataReturn {
  const wrapped = form.shownData ?? form.data ?? EMPTY_DATA;
  const formOptional = form.optional ?? NO_FORM_OPTIONAL;
  const { path: pathPrefix } = scope;

  // `wrapped.value` is the form-data container `{ value: domainData }`.
  // `getByPath` already understands the wrapper, but `rootData` exposes
  // the unwrapped domain value to keep call sites symmetric with
  // `siblingValue<T>()` returning `T`.
  const rootData = computed<unknown>(() => {
    const w = wrapped.value as { value?: unknown } | undefined;
    return w?.value;
  });

  function getValueAt(path: string): ComputedRef<unknown> {
    return computed(() => {
      const w = wrapped.value as Record<string, unknown> | undefined;
      if (!w) return undefined;
      return getByPath(w, path);
    });
  }

  /** The value of the field `name` below this position. */
  function readSibling(name: string): unknown {
    const w = wrapped.value as Record<string, unknown> | undefined;
    return w ? getByPath(w, joinPath(pathPrefix.value, name)) : undefined;
  }

  function siblingValue<T = unknown>(name: string): ComputedRef<T | undefined> {
    return computed(() => readSibling(name) as T | undefined);
  }

  function setValueAt(path: string, value: unknown): void {
    const w = form.data?.value as Record<string, unknown> | undefined;
    if (!w) return;
    setByPath(w, path, value);
    // Committed like a user edit: `AsForm` emits `change` ("update").
    form.change?.("update", path, value);
  }

  function setSibling(name: string, value: unknown): void {
    setValueAt(joinPath(pathPrefix.value, name), value);
  }

  const displayText: UseAsDataReturn["displayText"] = form.state
    ? fieldDisplayText(form.state, readSibling)
    : () => "";

  return {
    rootData,
    getValueAt,
    siblingValue,
    setValueAt,
    setSibling,
    displayText,
    optionalMode: formOptional.mode,
    edit: formOptional.edit,
  };
}
