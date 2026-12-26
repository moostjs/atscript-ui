import { DEV, deepEqual, type FormFieldDef } from "@atscript/ui";
import {
  createField,
  isListInput,
  isSameField,
  type FixedFieldProps,
  type ShownFieldProps,
  type UseAsFieldOptions,
  type UseAsFieldReturn,
} from "@atscript/ui-core/form";
import {
  computed,
  inject,
  normalizeClass,
  onScopeDispose,
  toValue,
  unref,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type StyleValue,
  type WritableComputedRef,
} from "vue";
import { useTypingHold } from "./_editing-hold";
import { useFieldModel } from "./_field-model";
import { toOpaque, type AsFieldPosition } from "./field-position";
import { ACTION_HANDLER_KEY, FORM_DATA_KEY } from "./internal-keys";
import { followField, givenField, useFieldScope, useFormHandle } from "./use-form-context";

export type { UseAsFieldOptions, UseAsFieldReturn } from "@atscript/ui-core/form";

/** What the app gives a row of an array itself. */
type RowProps = "onRemove" | "canRemove" | "removeLabel" | "arrayIndex";

/** The props of a component in the `types` map that are values. */
interface FieldValues
  extends
    Omit<FixedFieldProps, "field" | "model" | "onBlur" | "displayText">,
    Omit<ShownFieldProps, "style" | RowProps> {
  /** The absolute path: `"shipTo.city"`, `"lines.0.qty"`. Moves with its array row. */
  path: string;
  /** The error to show: the server's, else the app's own, else that of the rules. */
  error?: string;
  /** Changed since the baseline of the change tracking. */
  isDirty: boolean;
  /** For `aria-describedby` of the input: the ids of the texts that are there. */
  ariaDescribedBy?: string;
  class: string;
  style?: StyleValue;
}

export interface UseAsFormFieldOptions {
  /** An error of your own for the field, below the form's `errors`. */
  error?: MaybeRefOrGetter<string | undefined>;
}

/** What a component in the `types` map gets as props: each value as a ref. */
export type UseAsFormFieldReturn<V = unknown> = {
  readonly [K in keyof FieldValues]-?: ComputedRef<FieldValues[K]>;
} & {
  /** The value: `v-model="model"`, or write what an emptied input means (`emptiedValue`). */
  model: WritableComputedRef<V>;
  /** Call it when the focus leaves the whole control: it validates the field. */
  onBlur: () => void;
  /** Runs an action of the form: `onAction(formAction.id)`. */
  onAction: (name: string) => void;
  /** The value as text, for a field that is only read. Reactive. */
  displayText: () => string;
  /** What `@ui.form.attr` says that is none of the values here, such as `inputmode`. */
  attrs: ComputedRef<Record<string, unknown>>;
  /** The position of the fields inside this one, for `<AsFieldScope :position>`. */
  position: AsFieldPosition;
};

/** The names of {@link FieldValues}: `true` for one that the model has apart from the others. */
const VALUES: Record<keyof FieldValues, boolean> = {
  path: true,
  error: true,
  isDirty: true,
  ariaDescribedBy: true,
  class: true,
  field: false,
  value: false,
  type: false,
  name: false,
  label: false,
  description: false,
  hint: false,
  placeholder: false,
  title: false,
  singularLabel: false,
  disabled: false,
  hidden: false,
  readonly: false,
  required: false,
  optional: false,
  optionalMode: false,
  onToggleOptional: false,
  switchedOn: false,
  emptiedValue: false,
  options: false,
  valueHelp: false,
  maxLength: false,
  autocomplete: false,
  level: false,
  formAction: false,
  prefix: false,
  suffix: false,
  prefixIcon: false,
  suffixIcon: false,
  hasAdornment: false,
  currencyCode: false,
  unitCode: false,
  scale: false,
  precisionScale: false,
  style: false,
  inputId: false,
  errorId: false,
  descId: false,
  statusId: false,
};
const PROPS = new Set([
  ...Object.keys(VALUES),
  "model",
  "onBlur",
  "displayText",
  "onRemove",
  "canRemove",
  "removeLabel",
  "arrayIndex",
]);

/**
 * A field of the form's type, at the position of the component: its value, its texts, its state,
 * and what to call when the user edits it, for markup of your own. The field is part of the form,
 * validated and reset with it, while the component is mounted.
 *
 * ```ts
 * const props = defineProps<{ field: FormFieldDef }>();
 * const { model, label, error, onBlur, inputId } = useAsField<string>(() => props.field);
 * ```
 *
 * A field from `fieldOf(def, "name")` brings the type of its value.
 */
export function useAsField<V = unknown>(
  field: MaybeRefOrGetter<FormFieldDef<V> | FormFieldDef>,
  options?: UseAsFormFieldOptions,
): UseAsFormFieldReturn<V>;
/** A field of the form around the caller, registered with it while the component is mounted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useAsField<TValue = any, TFormData = any, TContext = any>(
  opts: UseAsFieldOptions<TValue, TFormData, TContext>,
): UseAsFieldReturn<TValue>;
export function useAsField(
  source: MaybeRefOrGetter<FormFieldDef> | UseAsFieldOptions,
  options: UseAsFormFieldOptions = {},
): UseAsFormFieldReturn | UseAsFieldReturn {
  if (source && "getValue" in source) return useOwnField(source);
  return useFormField(source, options);
}

function useOwnField(opts: UseAsFieldOptions): UseAsFieldReturn {
  // The data `useAsState` was given: a root without `useAsForm` provides no other.
  const form = { ...useFormHandle(), data: inject(FORM_DATA_KEY, undefined) };
  const field = createField(form, useFieldScope(), opts);
  onScopeDispose(field.start());
  return field;
}

function useFormField(
  source: MaybeRefOrGetter<FormFieldDef>,
  options: UseAsFormFieldOptions,
): UseAsFormFieldReturn {
  const follow = followField(source);
  const fieldNow = () => givenField(follow(), "useAsField");
  const onAction = inject(ACTION_HANDLER_KEY, () => {});
  const { model, level, replace } = useFieldModel(
    {
      get field() {
        return fieldNow();
      },
      get error() {
        return toValue(options.error);
      },
    },
    "useAsField",
  );
  const holdsFields = model.value.fixed.level !== undefined && !isListInput(fieldNow());

  watch(fieldNow, (next, last) => {
    // A row that moved is the same field at another index.
    const isHere = next.path === last.path || (isIndex(next.path) && isIndex(last.path));
    if (isHere && (holdsFields || isSameField(last, next))) return;
    if (holdsFields) {
      if (DEV) sayWithoutKey(last, next);
      return;
    }
    replace(isHere ? model.value.state() : undefined);
  });

  const hold = useTypingHold();

  const shownOrFixed = (name: string) => () => {
    const { fixed, shown } = model.value;
    // None after a function of the app threw in the first one.
    const now = shown.value as object | undefined;
    return Reflect.get(now && name in now ? now : fixed, name) as unknown;
  };
  const values: Record<string, ComputedRef<unknown>> = {
    path: computed(() => model.value.path.value),
    error: computed(() => model.value.error.value),
    isDirty: computed(() => model.value.isDirty.value),
    ariaDescribedBy: computed(() => model.value.ariaDescribedBy.value),
    class: computed(() =>
      normalizeClass(["as-grid-item", model.value.classes(), model.value.gridClasses]),
    ),
  };
  for (const [name, isApart] of Object.entries(VALUES)) {
    if (!isApart) values[name] = computed(shownOrFixed(name));
  }
  const isUnset = () => model.value.fixed.model.value == null;
  // Emptied, an optional field is unset. Its input stays while the user is in it.
  const switchedOn = shownOrFixed("switchedOn");
  values.switchedOn = computed(
    () => switchedOn() ?? ((hold.editing.value && isUnset()) || undefined),
  );

  const attrs = computed<Record<string, unknown>>((last) => {
    const others = Object.entries(model.value.shown.value ?? {}).filter(([key]) => !PROPS.has(key));
    const now = Object.fromEntries(others);
    return last && deepEqual(last, now) ? last : now;
  });

  const { scope, fixed } = model.value;
  return {
    ...(values as unknown as { [K in keyof FieldValues]-?: ComputedRef<FieldValues[K]> }),
    model: computed({
      get: () => model.value.fixed.model.value,
      set: (value) => {
        model.value.fixed.model.value = value;
        hold.onEdit();
      },
    }),
    onBlur: () => {
      model.value.fixed.onBlur();
      hold.onLeave();
    },
    onAction,
    displayText: () => model.value.fixed.displayText(),
    attrs,
    position: toOpaque({
      // An input may become another one, hidden by another rule (`replace`).
      scope: holdsFields
        ? scope
        : { ...scope, hidden: computed(() => !!unref(model.value.scope.hidden)) },
      level: fixed.level ?? level,
      model: fixed.model,
    }),
  };
}

const isIndex = (path: string) => /^\d+$/.test(path);

function sayWithoutKey(last: FormFieldDef, next: FormFieldDef): void {
  console.error(
    `[atscript-ui] A component with \`useAsField\` got the field "${next.path}" in place of "${last.path}", ` +
      "and what is inside it stays at the first one. Give the component a `:key`, such as the `path` of its field.",
  );
}
