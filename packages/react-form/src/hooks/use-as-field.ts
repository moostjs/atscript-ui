import { useId } from "react";
import {
  isArrayField,
  isObjectField,
  isTupleField,
  isUnionField,
  resolveComponent,
  type FormFieldDef,
} from "@atscript/ui";
import {
  createField,
  createFieldModel,
  type FieldModel,
  type TFormRule,
} from "@atscript/ui-core/form";
import { computed, plainOf, type ComputedRef, type Unit } from "@atscript/ui-core/reactivity";
import type { TAsComponentProps, TAsFieldComponent } from "../components/types";
import { classesOn, cx, styleOf } from "./class-names";
import {
  useAsPosition,
  useFieldKey,
  useFormContext,
  useMaybeFormPosition,
  type AsFieldPosition,
  type FormContextValue,
} from "./context";
import { useAsTexts } from "./use-as-locale";
import { useLiveField } from "./use-live-field";
import { useLive, useTracked, useUnit } from "./use-tracked";

export interface UseAsFieldOptions {
  /** An error of your own for the field, below the form's `errors`. */
  error?: string;
  /** For a row of an array: removes it. */
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
}

export interface UseAsFieldReturn<V = unknown> extends TAsComponentProps<V> {
  /**
   * The component the form's maps have for the field, which takes the other properties as its
   * props; `undefined` when they have none.
   */
  component: TAsFieldComponent | undefined;
  /** The position of the fields inside this one, for `<AsFieldScope position={…}>`. */
  position: AsFieldPosition;
}

/**
 * One field of the form, at the position of the component: its value, its texts, its state, and
 * what to call when the user edits it. The field is part of the form, validated and reset with
 * it, while the component is mounted.
 *
 * ```tsx
 * function NameField({ field }: { field: FormFieldDef }) {
 *   const { value, onChange, onBlur, label, error } = useAsField<string>(field);
 *   …
 * }
 * ```
 *
 * `<AsField>` is this hook with the component of the form's maps.
 */
export function useAsField<V = unknown>(
  field: FormFieldDef,
  options: UseAsFieldOptions = {},
): UseAsFieldReturn<V> {
  const { error, onRemove, canRemove, removeLabel, arrayIndex } = options;
  const context = useFormContext("useAsField");
  const position = useAsPosition();
  const texts = useAsTexts();
  const id = useId();
  const live = useLive({ error });
  const unit = useUnit(() => {
    const { form, clientFactory, hideRootTitle } = context;
    const model = createFieldModel(form.handle, position.scope, followError(field, live), {
      texts,
      clientFactory,
      id: `as-field-${id}`,
      level: position.level,
      locale: () => texts.locale(),
      hideRootTitle,
    });
    return createFieldUnit(context, model, position);
  }, useFieldKey(field));
  const component = useTracked(unit.component);
  const readsValue = component?.readsValue !== false || !unit.holdsFields;
  const props = useTracked(readsValue ? unit.props : unit.propsWithoutValue);
  return {
    ...(props as TAsComponentProps<V>),
    onRemove,
    canRemove,
    removeLabel,
    arrayIndex,
    component,
    position: unit.position,
  };
}

const followError = (field: FormFieldDef, live: Pick<UseAsFieldOptions, "error">) => ({
  field,
  get error() {
    return live.error;
  },
});

interface FieldUnit extends Unit {
  holdsFields: boolean;
  component: ComputedRef<TAsFieldComponent | undefined>;
  props: ComputedRef<TAsComponentProps>;
  propsWithoutValue: ComputedRef<TAsComponentProps>;
  position: AsFieldPosition;
}

function createFieldUnit(
  { form, types, components }: FormContextValue,
  model: FieldModel,
  around: AsFieldPosition,
): FieldUnit {
  const { model: value, ...fixed } = model.fixed;
  const { field } = fixed;
  const onChange = (next: unknown) => {
    value.value = next;
  };
  const isSet = computed(() => value.value != null);
  const className = computed(() =>
    cx("as-grid-item", classesOn(model.classes()), model.gridClasses),
  );
  const propsWithoutValue = computed(() => {
    const { value: shownValue, ...shown } = model.shown.value;
    return {
      ...fixed,
      value: shownValue,
      onChange,
      onAction: form.invokeAction,
      ...shown,
      style: styleOf(shown.style),
      path: model.path.value,
      error: model.error.value,
      isSet: isSet.value,
      isDirty: model.isDirty.value,
      ariaDescribedBy: model.ariaDescribedBy.value,
      className: className.value,
    };
  });
  return {
    holdsFields:
      isObjectField(field) || isArrayField(field) || isTupleField(field) || isUnionField(field),
    component: computed(
      () =>
        resolveComponent(model.renderedAs(), {
          components: components.value,
          types: types.value,
        }) as TAsFieldComponent | undefined,
    ),
    propsWithoutValue,
    props: field.phantom
      ? propsWithoutValue
      : computed(() => ({ ...propsWithoutValue.value, value: plainOf(value.value) })),
    position: { scope: model.scope, level: fixed.level ?? around.level },
    start: () => model.start(),
  };
}

export interface UseAsCustomFieldOptions<V, TFormData = unknown, TFormContext = unknown> {
  /** Where its errors belong in the form's data, dotted. */
  path: string;
  value: V;
  onChange: (value: V) => void;
  /** Run as you type (see `firstValidation`) and on submit, which a failing one refuses. */
  rules?: TFormRule<V, TFormData, TFormContext>[];
  /** What a reset of the form writes. Only for a value kept outside the form's data. */
  resetValue?: V;
}

export interface UseAsCustomFieldReturn {
  /** The error to show: the form's, else that of the first failing rule. */
  error: string | undefined;
  onBlur: () => void;
  isDirty: boolean;
}

/**
 * A value with rules of your own in the form around the component, which `<AsField>` knows
 * nothing about: a second rule beside a field's, or a value kept outside the form's data. For a
 * field of the form's definition use `useAsField`.
 */
export function useAsCustomField<V, TFormData = unknown, TFormContext = unknown>(
  options: UseAsCustomFieldOptions<V, TFormData, TFormContext>,
): UseAsCustomFieldReturn {
  const { form, scope } = useMaybeFormPosition();
  const live = useLiveField<V, typeof options & { onChange(value: V | undefined): void }>(
    options as never,
  );
  const unit = useUnit(() => {
    const field = createField<V, TFormData, TFormContext>(form, scope, {
      getValue: () => live.model.value as V,
      setValue: (value) => {
        live.model.value = value;
      },
      path: () => live.path,
      // The rules of the last render, one after the other.
      rules: [
        (value, data, context) => {
          for (const rule of live.rules ?? []) {
            const result = rule(value, data, context);
            if (result !== true) return result;
          }
          return true;
        },
      ],
      ...("resetValue" in options && { resetValue: options.resetValue }),
    });
    const shown = computed(() => ({ error: field.error.value, isDirty: field.isDirty.value }));
    return { shown, onBlur: field.onBlur, start: () => field.start() };
  });
  return { ...useTracked(unit.shown), onBlur: unit.onBlur };
}
