import {
  createFieldModel,
  type FieldModel,
  type FieldModelProps,
  type FieldModelState,
  type FieldScope,
} from "@atscript/ui-core/form";
import { inject, onScopeDispose, shallowRef, useId, type ShallowRef } from "vue";
import {
  DISMISS_EXTERNAL_AT_KEY,
  ERRORS_KEY,
  FORM_NORMALIZED_DATA_KEY,
  HIDE_ROOT_TITLE_KEY,
  LEVEL_KEY,
} from "./internal-keys";
import { ROOT_LEVEL } from "./use-as-level";
import { useLocaleOr } from "./use-as-locale";
import { useValueHelpEnvironment } from "./use-as-value-help";
import { useFormContext } from "./use-form-context";

interface RenderedFieldModel {
  /** Started; stopped with the caller. */
  model: ShallowRef<FieldModel>;
  /** The position around the caller, and its level. */
  around: FieldScope;
  level: number;
  /** Another model takes its place, for `props.field` as it is now. */
  replace: (before?: FieldModelState) => void;
}

/** The model of `props.field` (reactive props are followed), rendered by the caller. */
export function useFieldModel(props: FieldModelProps, caller: string): RenderedFieldModel {
  const { form, scope: around } = useFormContext(caller);
  const handle = {
    ...form,
    normalizedData: inject(FORM_NORMALIZED_DATA_KEY, undefined),
    errors: inject(ERRORS_KEY, undefined),
    dismissError: inject(DISMISS_EXTERNAL_AT_KEY, undefined),
  };
  const env = {
    ...useValueHelpEnvironment(),
    id: `as-field-${useId()}`,
    level: inject(LEVEL_KEY, ROOT_LEVEL).value,
    locale: useLocaleOr(),
    hideRootTitle: inject(HIDE_ROOT_TITLE_KEY, false),
  };
  const create = (before?: FieldModelState) => createFieldModel(handle, around, props, env, before);

  const model = shallowRef(create());
  let stop = model.value.start();
  onScopeDispose(() => stop());

  function replace(before?: FieldModelState) {
    const next = create(before);
    stop();
    model.value = next;
    stop = next.start();
  }
  return { model, around, level: env.level, replace };
}
