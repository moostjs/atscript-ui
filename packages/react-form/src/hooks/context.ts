import { createContext, use, useMemo, useState } from "react";
import type { ClientFactory, FormFieldDef, FormUnionVariant } from "@atscript/ui";
import {
  isSameField,
  type FieldScope,
  type Form,
  type FormHandle,
  type MaybeFormHandle,
} from "@atscript/ui-core/form";
import { computed, type ComputedRef, type Ref } from "@atscript/ui-core/reactivity";
import type { AsFieldComponents, AsTypeComponents } from "../components/types";
import type { AsFormHandle } from "./form-handle";
import { useAsUnitTexts } from "./use-as-locale";
import { useTracked } from "./use-tracked";

/** What a form root hands down: one object, the same for as long as its form is. */
export interface FormContextValue {
  form: Form;
  handle: AsFormHandle;
  clientFactory?: ClientFactory;
  /** The maps as they are now. */
  types: ComputedRef<AsTypeComponents>;
  components: ComputedRef<AsFieldComponents | undefined>;
  hideRootTitle: boolean;
}

export const FormContext = createContext<FormContextValue | null>(null);

/** The variants of the union a field stands for, and the switch between them. */
export interface AsUnionVariant {
  variants: FormUnionVariant[];
  /** The index of the variant shown. */
  currentIndex: number;
  /** Switches to another variant, with the data it had when it was left. */
  changeVariant: (index: number) => void;
}

declare const OPAQUE: unique symbol;

/**
 * Where in a form its fields are: below a field that holds others, such as an object or a row of
 * an array. `useAsField` returns the position inside a field, `<AsFieldScope>` hands it down.
 * Opaque: there is nothing in it to read.
 */
export interface AsFieldPosition {
  /** @internal */
  readonly [OPAQUE]: true;
}

/** What is in an {@link AsFieldPosition}. */
export interface FieldPosition {
  readonly scope: FieldScope;
  readonly level: number;
  readonly variant?: AsUnionVariant;
  /** The value of the field whose position it is. */
  readonly model?: { value: unknown };
  /** Whether an input row below has focus, for a container that swaps its editor. */
  readonly editing?: Ref<boolean>;
}

export const toOpaque = (position: FieldPosition) => position as unknown as AsFieldPosition;
export const fromOpaque = (position: AsFieldPosition | undefined) =>
  position as unknown as FieldPosition | undefined;

export const ROOT_POSITION: FieldPosition = {
  scope: { path: computed(() => "") },
  // The form's own root field is at level 0.
  level: -1,
};

export const PositionContext = createContext<FieldPosition>(ROOT_POSITION);

export const useMaybeFormContext = (): FormContextValue | null => use(FormContext);

/** The form around the caller; `hook` is named in the error of a caller outside one. */
export function useFormContext(hook: string): FormContextValue {
  const context = use(FormContext);
  if (!context)
    throw new Error(`[atscript-ui] ${hook} works inside <AsForm> or <AsFormRoot> only.`);
  return context;
}

/**
 * For the `deps` of a unit made for `field` at `scope`: it is made again when one of them is
 * another, and when the form starts its fields over (`mountKey`). The same field of a form's type
 * that was read again is no other one, though another object: the unit follows it.
 */
export function useFieldDeps(field: FormFieldDef, scope: FieldScope): readonly unknown[] {
  const { form } = useFormContext("A field");
  const [first, setFirst] = useState(field);
  const same = useMemo(
    () => first === field || (first.path === field.path && isSameField(first, field)),
    [first, field],
  );
  if (!same) setFirst(field);
  return [same ? first : field, scope, useTracked(form.remountKey)];
}

/** Throws a clear error for a field looked up by a name the form does not have. */
export function givenField(field: FormFieldDef, hook: string): FormFieldDef {
  if (field) return field;
  throw new Error(
    `[atscript-ui] ${hook} got no field. \`fieldOf(def, "name")\` finds one, and says so when there is none.`,
  );
}

export const useAsPosition = (): FieldPosition => use(PositionContext);

/** The form around the caller as the core takes it, and the caller's position in it. */
export function useFormPosition(hook: string): { form: FormHandle; scope: FieldScope } {
  const { form } = useFormContext(hook);
  return { form: form.handle, scope: useAsPosition().scope };
}

/** What a hook for a field that holds others takes, besides the field. */
export interface PositionOption {
  /**
   * `position` of `useAsField(field)`, for a component that calls both. Left out: the position
   * around the component, which is the field's below its `<AsField>` or `<AsFieldScope>`.
   */
  position?: AsFieldPosition | undefined;
}

/** The form, and the position inside `field`, which has to be that of a field with others in it. */
export function useInsideField(
  hook: string,
  field: FormFieldDef,
  { position }: PositionOption,
): { form: FormHandle; inside: FieldPosition } {
  const { form } = useFormContext(hook);
  const around = useAsPosition();
  const inside = fromOpaque(position) ?? around;
  const { path } = givenField(field, hook);
  const at = inside.scope.path.value;
  // A row, a variant and the form's own object have no path of their own to compare.
  if (path && at !== path && !at.endsWith(`.${path}`)) {
    throw new Error(
      `[atscript-ui] ${hook} needs the position of the field "${path}", and is at "${at}". Give it the one of ` +
        "the field: `const { position } = useAsField(field)`, then `{ position }` as its option.",
    );
  }
  return { form: form.handle, inside };
}

/** As {@link useFormPosition}, for what works outside a form too: with the app's texts alone. */
export function useMaybeFormPosition(): { form: MaybeFormHandle; scope: FieldScope } {
  const context = use(FormContext);
  const { t } = useAsUnitTexts();
  const outside = useMemo(() => ({ t }), [t]);
  return { form: context?.form.handle ?? outside, scope: useAsPosition().scope };
}
