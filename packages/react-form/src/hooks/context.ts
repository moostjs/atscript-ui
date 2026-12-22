import { createContext, use, useMemo } from "react";
import type { ClientFactory, FormFieldDef, FormUnionVariant } from "@atscript/ui";
import type { FieldScope, Form, FormHandle, MaybeFormHandle } from "@atscript/ui-core/form";
import { computed, type ComputedRef, type Ref } from "@atscript/ui-core/reactivity";
import type { TAsFieldComponents, TAsTypeComponents } from "../components/types";
import type { AsFormHandle } from "./form-handle";
import { useAsTexts } from "./use-as-locale";
import { useTracked } from "./use-tracked";

/** What a form root hands down: one object, the same for as long as its form is. */
export interface FormContextValue {
  form: Form;
  handle: AsFormHandle;
  clientFactory?: ClientFactory;
  /** The maps as they are now. */
  types: ComputedRef<TAsTypeComponents>;
  components: ComputedRef<TAsFieldComponents | undefined>;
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

/**
 * Where in a form its fields are: below a field that holds others, such as an object or a row of
 * an array. `useAsField` returns the position inside a field, `<AsFieldScope>` hands it down.
 * Opaque: its parts are no public API.
 */
export interface AsFieldPosition {
  /** @internal */
  readonly scope: FieldScope;
  /** @internal */
  readonly level: number;
  /** @internal */
  readonly variant?: AsUnionVariant;
  /** @internal Whether an input row below has focus, for a container that swaps its editor. */
  readonly editing?: Ref<boolean>;
}

export const ROOT_POSITION: AsFieldPosition = {
  scope: { path: computed(() => "") },
  // The form's own root field is at level 0.
  level: -1,
};

export const PositionContext = createContext<AsFieldPosition>(ROOT_POSITION);

export const useMaybeFormContext = (): FormContextValue | null => use(FormContext);

/** The form around the caller; `hook` is named in the error of a caller outside one. */
export function useFormContext(hook: string): FormContextValue {
  const context = use(FormContext);
  if (!context) throw new Error(`${hook} works inside <AsForm> or <AsFormRoot> only.`);
  return context;
}

/**
 * The key of a unit made for `field`: another one when the field is another one, and when the
 * form starts its fields over (`mountKey`).
 */
export function useFieldKey(field: FormFieldDef): object {
  const { form } = useFormContext("A field");
  const mount = useTracked(form.remountKey);
  return useMemo(() => ({ field, mount }), [field, mount]);
}

export const useAsPosition = (): AsFieldPosition => use(PositionContext);

/** The form around the caller as the core takes it, and the caller's position in it. */
export function useFormPosition(hook: string): { form: FormHandle; scope: FieldScope } {
  const { form } = useFormContext(hook);
  return { form: form.handle, scope: useAsPosition().scope };
}

/** As {@link useFormPosition}, for what works outside a form too: with the app's texts alone. */
export function useMaybeFormPosition(): { form: MaybeFormHandle; scope: FieldScope } {
  const context = use(FormContext);
  const { t } = useAsTexts();
  const outside = useMemo(() => ({ t }), [t]);
  return { form: context?.form.handle ?? outside, scope: useAsPosition().scope };
}
