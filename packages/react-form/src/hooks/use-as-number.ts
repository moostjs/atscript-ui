import type { ChangeEvent, ClipboardEvent, FocusEvent, KeyboardEvent, RefCallback } from "react";
import {
  createDateInput,
  createDecimal,
  createDualInput,
  createNumberInput,
  type UseAsDateReturn,
} from "@atscript/ui-core/form";
import { computed } from "@atscript/ui-core/reactivity";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { useAsTexts } from "./use-as-locale";
import { useAsTextInput, type UseAsTextInputReturn } from "./use-as-text-input";
import { useLiveField, type ValueProps } from "./use-live-field";
import { useTracked, useUnit } from "./use-tracked";

/** What the number hooks go by; the props of a field's component have all of it. */
export interface UseAsNumberOptions<V> extends ValueProps<V> {
  /** What an emptied input writes. Default `undefined`. */
  emptiedValue?: unknown;
  /** The field's own prefix and suffix (`$`, `kg`): a pasted text may carry them. */
  prefix?: string;
  suffix?: string;
  readonly?: boolean;
  /** Called when focus leaves the input. */
  onBlur?: () => void;
}

/** The props of an input for a number, for an `<input type="text">`. */
export interface AsNumberInputProps extends UseAsTextInputReturn {
  onKeyDown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
}

/** What a changed input writes: a `null` of the core is an emptied one. */
function commitTo<V>(live: UseAsNumberOptions<V> & { model: { value: V | undefined } }) {
  return (value: string | number | null) => {
    live.model.value = (value === null ? live.emptiedValue : value) as V;
  };
}

/**
 * A number edited in one text input, written the way the app's locale does: `<input
 * {...useAsNumberInput(props).inputProps} />`. What the user types stays as typed (`10.` on the
 * way to `10.7`) until focus leaves.
 */
export function useAsNumberInput<V = number | string | null>(
  options: UseAsNumberOptions<V>,
): { inputProps: AsNumberInputProps } {
  const texts = useAsTexts();
  const live = useLiveField<V, UseAsNumberOptions<V>>(options);
  const number = useUnit(() => ({
    ...createNumberInput({
      modelValue: () => live.model.value as number | string | null | undefined,
      onCommit: commitTo(live),
      locale: () => texts.locale(),
      prefix: () => live.prefix,
      suffix: () => live.suffix,
      readonly: () => live.readonly,
      onBlur: () => live.onBlur?.(),
    }),
    start: nothingToStart,
  }));
  const text = useAsTextInput(useTracked(number.editValue), (_text, event) =>
    number.onInput(event),
  );
  return {
    inputProps: {
      ...text,
      onKeyDown: (event) => number.onKeydown(event.nativeEvent),
      onFocus: (event) => number.onFocus(event.nativeEvent),
      onBlur: number.onBlur,
    },
  };
}
const nothingToStart = () => () => {};

export interface UseAsDecimalOptions<V> extends UseAsNumberOptions<V> {
  /** How many decimals to show. Default: {@link precisionScale}, else 2. More, when the value has more. */
  scale?: number;
  /** How many decimals the database stores. */
  precisionScale?: number;
}

export interface UseAsDecimalReturn {
  /** The input before the separator. It takes a whole number too: a typed separator goes on to the other one. */
  integerProps: AsNumberInputProps & AsDecimalPartProps;
  /** The input after it; without decimals (`scale` 0) there is none. */
  decimalProps: AsNumberInputProps & AsDecimalPartProps;
  /** How many decimals the input takes. */
  scale: number;
  decimalSeparator: string;
  isNegative: boolean;
  /** The value as text, as the locale writes it: `1,234.50`. */
  text: string;
}

export interface AsDecimalPartProps {
  ref: RefCallback<HTMLInputElement>;
  onPaste: (event: ClipboardEvent) => void;
}

/**
 * A decimal edited in two inputs, before and after the separator, that behave like one: the
 * arrow keys and a typed separator move between them, a pasted number is split. No digit is
 * lost: a value kept as a string stays one.
 */
export function useAsDecimal<V = number | string | null>(
  options: UseAsDecimalOptions<V>,
): UseAsDecimalReturn {
  const texts = useAsTexts();
  const live = useLiveField<V, UseAsDecimalOptions<V>>(options);
  const unit = useUnit(() => {
    const decimal = createDecimal({
      modelValue: () => live.model.value as number | string | null | undefined,
      scale: () => live.scale,
      storageScale: () => live.precisionScale,
      locale: () => texts.locale(),
      onCommit: commitTo(live),
    });
    const { scale, decimalSeparator, thousandsSeparator, parts, rawValue, displayValue } = decimal;
    const dual = createDualInput({
      scale: () => scale.value,
      decimalSeparator: () => decimalSeparator.value,
      thousandsSeparator: () => thousandsSeparator.value,
      prefix: () => live.prefix,
      suffix: () => live.suffix,
      readonly: () => live.readonly,
      parts: () => parts.value,
      rawValue: () => rawValue.value,
      setFromParts: decimal.setFromParts,
      setFromInput: decimal.setFromInput,
      onBlur: () => live.onBlur?.(),
    });
    const refTo = (input: typeof dual.integerInput) => (element: HTMLInputElement | null) => {
      input.value = element;
    };
    return {
      dual,
      integerRef: refTo(dual.integerInput),
      decimalRef: refTo(dual.decimalInput),
      shown: computed(() => ({
        integer: dual.integerDisplay.value,
        decimal: dual.decimalDisplay.value,
        scale: scale.value,
        decimalSeparator: decimalSeparator.value,
        isNegative: parts.value.sign === "-",
        text: displayValue.value,
      })),
      start: () => decimal.start(),
    };
  });
  const { integer, decimal, ...shown } = useTracked(unit.shown);
  const { dual, integerRef, decimalRef } = unit;
  const integerText = useAsTextInput(integer, (_text, event) => dual.onIntegerInput(event));
  const decimalText = useAsTextInput(decimal, (_text, event) => dual.onDecimalInput(event));
  return {
    ...shown,
    integerProps: {
      ...integerText,
      ref: integerRef,
      onKeyDown: (event) => dual.onIntegerKeydown(event.nativeEvent),
      onPaste: (event) => dual.onIntegerPaste(event.nativeEvent),
      onFocus: (event) => dual.onIntegerFocus(event.nativeEvent),
      onBlur: (event) => dual.onBlurAll(event.nativeEvent),
    },
    decimalProps: {
      ...decimalText,
      ref: decimalRef,
      onKeyDown: (event) => dual.onDecimalKeydown(event.nativeEvent),
      onPaste: (event) => dual.onDecimalPaste(event.nativeEvent),
      onFocus: (event) => dual.onDecimalFocus(event.nativeEvent),
      onBlur: (event) => dual.onBlurAll(event.nativeEvent),
    },
  };
}

export interface UseAsDateOptions<V> extends ValueProps<V> {
  kind: "date" | "datetime" | "time";
  /** What an emptied input writes. Default `undefined`. */
  emptiedValue?: unknown;
  /** The field: whether it stores a text or a timestamp. Without it the value it holds decides. */
  field?: { prop: TAtscriptAnnotatedType };
}

export interface AsDateInputProps {
  type: UseAsDateReturn["inputType"];
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

/** A date, a date with a time, or a time: `<input {...useAsDate({ ...props, kind: "date" })} />`. */
export function useAsDate<V = number | string | null>(
  options: UseAsDateOptions<V>,
): AsDateInputProps {
  const { kind, field } = options;
  const live = useLiveField<V, UseAsDateOptions<V>>(options);
  const date = useUnit(
    () => ({
      ...createDateInput({
        kind,
        prop: field?.prop,
        modelValue: () => live.model.value as number | string | null | undefined,
        onCommit: commitTo(live),
      }),
      start: nothingToStart,
    }),
    field?.prop,
  );
  return {
    type: date.inputType,
    value: useTracked(date.displayValue),
    onChange: (event) => date.setFromInput(event.currentTarget.value),
  };
}
