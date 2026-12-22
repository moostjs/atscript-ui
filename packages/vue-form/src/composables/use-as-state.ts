import type { ClientFactory } from "@atscript/ui";
import {
  createFormState,
  type TFormState,
  type TFormSubmitValidator,
  type UseAsStateReturn,
} from "@atscript/ui-core/form";
import { computed, inject, provide, toValue, type MaybeRef } from "vue";
import { FORM_CONTEXT_KEY, FORM_DATA_KEY, FORM_STATE_KEY } from "./internal-keys";
import { useAsTexts } from "./use-as-locale";
import { CLIENT_FACTORY_KEY } from "./use-as-value-help";

export type { TFormSubmitValidator, UseAsStateReturn } from "@atscript/ui-core/form";

/** The state of a form's fields (`createFormState`), provided to the fields below the caller. */
export function useAsState<TFormData, TContext>(opts: {
  formData: MaybeRef<TFormData>;
  formContext?: MaybeRef<TContext>;
  firstValidation?: MaybeRef<TFormState["firstValidation"] | undefined>;
  /**
   * The form's validator: a submit runs it, then the rules of every
   * registered field it does not judge (a control's own `useAsField` rules).
   * Without it, a submit runs every registered field's rules.
   */
  submitValidator?: TFormSubmitValidator;
  /**
   * The client factory dictionary texts are read with (`formState.displayText`):
   * the form's. Default: the one the form's pickers use — provided above it
   * (`CLIENT_FACTORY_KEY`), else the app-wide one.
   */
  clientFactory?: ClientFactory;
}): UseAsStateReturn {
  const state = createFormState({
    firstValidation: opts.firstValidation,
    submitValidator: opts.submitValidator,
    clientFactory: opts.clientFactory ?? inject(CLIENT_FACTORY_KEY, null) ?? undefined,
    texts: useAsTexts(),
  });
  state.start();

  provide(FORM_STATE_KEY, state.formState);
  provide(
    FORM_DATA_KEY,
    computed(() => toValue(opts.formData)),
  );
  provide(
    FORM_CONTEXT_KEY,
    computed(() => (opts.formContext ? toValue(opts.formContext) : undefined)),
  );
  return state;
}
