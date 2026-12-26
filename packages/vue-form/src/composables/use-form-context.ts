import {
  logFormError,
  type FieldScope,
  type FormEnvironment,
  type FormHandle,
  type MaybeFormHandle,
} from "@atscript/ui-core/form";
import {
  computed,
  getCurrentInstance,
  inject,
  isRef,
  provide,
  toValue,
  type MaybeRefOrGetter,
} from "vue";
import {
  CHANGE_HANDLER_KEY,
  FORM_CONTEXT_KEY,
  FORM_OPTIONAL_KEY,
  FORM_PATCH_KEY,
  FORM_STATE_KEY,
  GONE_KEY,
  HIDDEN_KEY,
  LOCK_KEY,
  PATH_PREFIX_KEY,
  ROOT_DATA_KEY,
  UNION_CONTEXT_KEY,
} from "./internal-keys";
import type { FormFieldDef } from "@atscript/ui";
import type { TAsUnionContext } from "../components/types";
import { useAsTexts } from "./use-as-locale";
import { useAsModelTexts } from "./use-as-model-texts";

const EMPTY_PREFIX = computed(() => "");

/** The form around the caller, put together from the injection keys; outside a form, its texts alone. */
export function useFormHandle(): MaybeFormHandle {
  return {
    state: inject(FORM_STATE_KEY, undefined),
    data: inject(ROOT_DATA_KEY, undefined),
    context: inject(FORM_CONTEXT_KEY, undefined),
    change: inject(CHANGE_HANDLER_KEY, undefined),
    optional: inject(FORM_OPTIONAL_KEY, undefined),
    // Absent when `track-changes` is off: `useAsFormPatch()` would throw.
    patch: inject(FORM_PATCH_KEY, undefined),
    onError: useFunctionErrors().onError,
    t: useAsTexts().t,
    modelT: useAsModelTexts(),
  };
}

/** Where what the functions of a form throw goes: to the app's error handler, else to the console. */
export function useFunctionErrors(): Required<
  Pick<FormEnvironment, "onError" | "onFunctionError">
> {
  const instance = getCurrentInstance();
  function onFunctionError(error: unknown, name: string) {
    // The one of now: an app may install it after the form is there.
    const handler = instance?.appContext.config.errorHandler;
    if (handler) handler(error, instance.proxy, name);
    else logFormError(error, name);
  }
  return {
    onError: (error, path) => onFunctionError(error, `@ui.form.fn.value of the field "${path}"`),
    onFunctionError,
  };
}

/** The caller's position in the form's tree. */
export function useFieldScope(): FieldScope {
  return {
    path: inject(PATH_PREFIX_KEY, EMPTY_PREFIX),
    lock: inject(LOCK_KEY, undefined),
    hidden: inject(HIDDEN_KEY, undefined),
    gone: inject(GONE_KEY, undefined),
  };
}

/** The form around the caller and its position in it. Throws outside a form. */
export function useFormContext(componentName: string): { form: FormHandle; scope: FieldScope } {
  const form = useFormHandle();
  if (!form.state) {
    throw new Error(`[atscript-ui] ${componentName} must be used inside an AsForm component`);
  }
  if (!form.data) {
    throw new Error(
      `[atscript-ui] ${componentName} must be used inside an AsForm component (missing root data)`,
    );
  }
  return { form: form as FormHandle, scope: useFieldScope() };
}

/**
 * `field` as it is now. Given as the component's own `field` prop, that is the prop: another object
 * once the form's type was read again.
 */
export function followField<F extends FormFieldDef>(field: MaybeRefOrGetter<F>): () => F {
  if (typeof field === "function" || isRef(field)) return () => toValue(field);
  const props = getCurrentInstance()?.props;
  return props?.field === field ? () => props.field as F : () => field;
}

/** Throws a clear error for a field looked up by a name the form does not have. */
export function givenField<F extends FormFieldDef>(field: F, caller: string): F {
  if (field) return field;
  throw new Error(
    `[atscript-ui] ${caller} got no field. \`fieldOf(def, "name")\` finds one, and says so when there is none.`,
  );
}

/**
 * Consume and clear the union context injection.
 *
 * Structured components (object, tuple, array, field-shell) call this to
 * read the union context provided by `AsUnion` and immediately clear it
 * so nested children don't inherit it.
 */
export function useAsUnionVariant(): TAsUnionContext | undefined {
  const unionCtx = inject(UNION_CONTEXT_KEY, undefined);
  provide(UNION_CONTEXT_KEY, undefined);
  return unionCtx;
}
