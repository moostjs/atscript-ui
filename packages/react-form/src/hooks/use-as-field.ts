import { useId } from "react";
import {
  isArrayField,
  isObjectField,
  isTupleField,
  isUnionField,
  findComponent,
  resolveComponent,
  DEV,
  type FormFieldDef,
} from "@atscript/ui";
import {
  createField,
  createFieldModel,
  createTypingHold,
  type FieldModel,
  type TFormRule,
} from "@atscript/ui-core/form";
import { computed, plainOf, type ComputedRef, type Unit } from "@atscript/ui-core/reactivity";
import type { AsComponentProps, AsFieldComponent } from "../components/types";
import { classesOn, cx, styleOf } from "../class-names";
import {
  givenField,
  toOpaque,
  useAsPosition,
  useFieldDeps,
  useFormContext,
  useFormPosition,
  type AsFieldPosition,
  type FieldPosition,
  type FormContextValue,
} from "./context";
import { useAsUnitTexts } from "./use-as-locale";
import { useSameField } from "./same";
import { useRuledUnit, type Model } from "./use-live-field";
import { useTracked, useUnit } from "./use-tracked";

export interface UseAsFieldOptions {
  /** An error of your own for the field, below the form's `errors`. */
  error?: string | undefined;
  /** For a row of an array: removes it. */
  onRemove?: (() => void) | undefined;
  canRemove?: boolean | undefined;
  removeLabel?: string | undefined;
  arrayIndex?: number | undefined;
  /**
   * For an object, an array, a tuple or a union: whether `value` is there, and the component
   * renders again for every change inside it. Default `false`, as the fields inside render on
   * their own: `value` is then `undefined`. `true` for a control that edits the value as a whole,
   * such as a list of chips. `"component"`: what the component of the form's maps says
   * (`readsValue`), as `<AsField>` does. Any other field has its value always.
   */
  followValue?: boolean | "component" | undefined;
}

export interface UseAsFieldReturn<V = unknown> extends AsComponentProps<V> {
  /**
   * The component the form's maps have for the field, which takes the other properties as its
   * props; `undefined` when they have none.
   */
  component: AsFieldComponent | undefined;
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
 * A field from `fieldOf(def, "name")` brings the type of its value. `<AsField>` is this hook with
 * the component of the form's maps.
 */
export function useAsField<V = unknown>(
  given: FormFieldDef<V> | FormFieldDef,
  options: UseAsFieldOptions = {},
): UseAsFieldReturn<V> {
  const field = useSameField(givenField(given, "useAsField"));
  const { error, onRemove, canRemove, removeLabel, arrayIndex, followValue } = options;
  const context = useFormContext("useAsField");
  const position = useAsPosition();
  const texts = useAsUnitTexts();
  const id = useId();
  const create = (live: Live, before?: FieldUnit) => {
    const { form, clientFactory, hideRootTitle } = context;
    const at: FieldPlace = { path: field.path, around: position, mountKey: form.remountKey.value };
    const model = createFieldModel(
      form.handle,
      position.scope,
      followProps(live),
      {
        texts,
        clientFactory,
        id: `as-field-${id}`,
        level: position.level,
        locale: () => texts.locale(),
        hideRootTitle,
      },
      before && isSamePlace(before.at, at) ? before.state() : undefined,
    );
    return createFieldUnit(context, model, at, followValue !== "component");
  };
  // What an emptied input writes depends on the mode of the form, and is read once.
  const isEdit = useTracked(context.form.handle.optional.edit);
  const deps = [...useFieldDeps(field, position.scope), isEdit];
  const unit = useUnit(create, { field, error }, deps);
  const component = useTracked(unit.component);
  // Only for `<AsField>`, which renders it: an app's own control needs no component of that name.
  if (DEV && field.component && followValue === "component") {
    resolveComponent(field, { components: context.components.value, types: context.types.value });
  }
  const follows =
    !unit.holdsFields ||
    (followValue === "component" ? component?.readsValue !== false : followValue);
  const props = useTracked(unit.props);
  // By itself: no function of the app that throws for what was typed may hold that back.
  const value = useTracked<unknown>(follows ? unit.value : notFollowed);
  const returned = {
    ...(props as AsComponentProps<V>),
    ...(value !== NOT_FOLLOWED && { value: value as V }),
    onRemove,
    canRemove,
    removeLabel,
    arrayIndex,
    component,
    position: unit.position,
  };
  return DEV && !follows && followValue === undefined ? sayingItsValue(returned) : returned;
}

/** In development: an error when the `value` that is not there is read after all. */
function sayingItsValue<T extends UseAsFieldReturn<any>>(returned: T): T {
  return Object.defineProperty(returned, "value", {
    enumerable: true,
    get() {
      console.error(
        `[atscript-ui] \`value\` of the field "${returned.path}" is not there: the fields inside it ` +
          "render on their own. A control for the whole value asks for it: " +
          "`useAsField(field, { followValue: true })`; `followValue: false` ends this message.",
      );
      return undefined;
    },
  });
}

const NOT_FOLLOWED = Symbol();
const notFollowed = () => NOT_FOLLOWED;

interface Live extends Pick<UseAsFieldOptions, "error"> {
  field: FormFieldDef;
}

const followProps = (live: Live) => ({
  get field() {
    return live.field;
  },
  get error() {
    return live.error;
  },
});

/** Where a field is: another one there, once the form's type was read again, takes its state over. */
interface FieldPlace {
  path: string;
  around: FieldPosition;
  mountKey: number;
}

const isSamePlace = (a: FieldPlace, b: FieldPlace) =>
  a.path === b.path && a.around === b.around && a.mountKey === b.mountKey;

interface FieldUnit extends Unit {
  at: FieldPlace;
  state: FieldModel["state"];
  holdsFields: boolean;
  component: ComputedRef<AsFieldComponent | undefined>;
  /**
   * Reads all but the value; for a field without data, what it shows is among them. No computed: see
   * `readShown` of the core.
   */
  props: () => AsComponentProps;
  value: ComputedRef<unknown>;
  position: AsFieldPosition;
}

function createFieldUnit(
  { form, types, components }: FormContextValue,
  model: FieldModel,
  at: FieldPlace,
  /** Drawn by the app, not by `<AsField>`, whose components tell of the focus in their shell. */
  isOwnMarkup: boolean,
): FieldUnit {
  const { model: value, ...fixed } = model.fixed;
  const { field } = fixed;
  const { editing } = at.around;
  const holdsFields =
    isObjectField(field) || isArrayField(field) || isTupleField(field) || isUnionField(field);
  const hold = isOwnMarkup ? createTypingHold(editing) : undefined;
  const onChange = (next: unknown) => {
    value.value = next;
    hold?.onEdit();
  };
  const onBlur = () => {
    fixed.onBlur();
    hold?.onLeave();
  };
  const isSet = computed(() => value.value != null);
  const props = () => {
    const { value: shownValue, ...shown } = model.readShown();
    return {
      ...fixed,
      value: shownValue,
      onChange,
      onBlur,
      onAction: form.invokeAction,
      ...shown,
      // Emptied, an optional field is unset. Its input stays while the user is in it.
      ...(hold?.editing.value && !isSet.value && { switchedOn: true }),
      style: styleOf(shown.style),
      path: model.path.value,
      error: model.error.value,
      isSet: isSet.value,
      isDirty: model.isDirty.value,
      ariaDescribedBy: model.ariaDescribedBy.value,
      className: cx("as-grid-item", classesOn(model.classes()), model.gridClasses),
    };
  };
  return {
    at,
    state: model.state,
    holdsFields,
    component: computed(
      () =>
        findComponent(model.renderedAs(), {
          components: components.value,
          types: types.value,
        }) as AsFieldComponent | undefined,
    ),
    props,
    value: computed(() => (field.phantom ? NOT_FOLLOWED : plainOf(value.value))),
    position: toOpaque({
      scope: model.scope,
      level: fixed.level ?? at.around.level,
      model: value,
      // For the shell of a single value: a union around it keeps the input while it is emptied.
      ...(!holdsFields && editing && { editing }),
    }),
    start() {
      const stop = model.start();
      const letGo = hold?.start();
      return () => {
        letGo?.();
        stop();
      };
    },
  };
}

export interface UseAsCustomFieldOptions<V, TFormData = unknown, TFormContext = unknown> {
  /** Where its errors belong in the form's data, dotted. */
  path: string;
  value: V;
  onChange: (value: V) => void;
  /** Run as you type (see `firstValidation`) and on submit, which a failing one refuses. */
  rules?: TFormRule<V, TFormData, TFormContext>[] | undefined;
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
  const { form, scope } = useFormPosition("useAsCustomField");
  type Live = typeof options & { onChange(value: V | undefined): void };
  const unit = useRuledUnit(
    (live: Live & { model: Model<V> }) => {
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
        ...("resetValue" in live && { resetValue: live.resetValue }),
      });
      const shown = () => ({ error: field.error.value, isDirty: field.isDirty.value });
      return { shown, onBlur: field.onBlur, start: () => field.start() };
    },
    options as never,
    [form, scope],
  );
  return { ...useTracked(unit.shown), onBlur: unit.onBlur };
}
