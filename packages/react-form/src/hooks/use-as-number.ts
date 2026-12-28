import type { ChangeEvent, ClipboardEvent, FocusEvent, KeyboardEvent, RefCallback } from "react";
import {
  createDateInput,
  createDecimal,
  createDecimalInput,
  createDualInput,
  createFieldNumberInput,
  type DecimalInput,
  type UseAsDateReturn as CoreDate,
} from "@atscript/ui-core/form";
import { computed } from "@atscript/ui-core/reactivity";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { useAsUnitTexts } from "./use-as-locale";
import { useAsTextInput, type AsTextInputProps } from "./use-as-text-input";
import { useFieldUnit, type ValueProps } from "./use-live-field";
import { useTracked } from "./use-tracked";

/** What the number hooks go by; the props of a field's component have all of it. */
export interface UseAsNumberInputOptions<V> extends ValueProps<V> {
  /** The field, for `useAsNumberInput`: whether it stores a number, or the text of a decimal. Without it: a number. */
  field?: { prop: TAtscriptAnnotatedType } | undefined;
  /** What an emptied input writes. Default `undefined`. */
  emptiedValue?: unknown;
  /** The field's own prefix and suffix (`$`, `kg`): a pasted text may carry them. */
  prefix?: string | undefined;
  suffix?: string | undefined;
  /** The currency of an amount: some countries write other separators in amounts. */
  currencyCode?: string | undefined;
  readonly?: boolean | undefined;
  /** Called when focus leaves the input. */
  onBlur?: (() => void) | undefined;
}

/** The props of an input for a number, for an `<input type="text">`. */
export interface AsNumberInputProps extends AsTextInputProps {
  onKeyDown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
}

export interface UseAsNumberInputReturn {
  inputProps: AsNumberInputProps;
}

/** What a changed input writes: a `null` of the core is an emptied one. */
function commitTo<V>(live: UseAsNumberInputOptions<V> & { model: { value: V | undefined } }) {
  return (value: string | number | null) => {
    live.model.value = (value === null ? live.emptiedValue : value) as V;
  };
}

/**
 * A number edited in one text input, written the way the app's locale does: `<input
 * {...useAsNumberInput(props).inputProps} />`. What the user types stays as typed (`10.` on the
 * way to `10.7`) until focus leaves.
 *
 * It writes a number. With the props of a field that stores a decimal (`field`), it writes the
 * text the field keeps, as {@link useAsDecimalInput} does.
 */
export function useAsNumberInput<V = number | string | null>(
  options: UseAsNumberInputOptions<V> & FieldOfText<V>,
): UseAsNumberInputReturn {
  const texts = useAsUnitTexts();
  const prop = options.field?.prop;
  const number = useFieldUnit(
    (live) => createFieldNumberInput(prop, numberTextOf(live, texts)),
    options,
    [prop],
  );
  return { inputProps: useNumberTextProps(number) };
}

/** A value that is a text needs its `field`: without one a number would be written. */
export type FieldOfText<V> = [V] extends [string | null | undefined]
  ? [V] extends [null | undefined]
    ? unknown
    : Required<Pick<UseAsNumberInputOptions<V>, "field">>
  : unknown;

type LiveDecimal<V> = UseAsDecimalOptions<V> & { model: { value: V | undefined } };

/** What the units of the core read of the options, and what they write. */
const numberTextOf = <V>(live: LiveDecimal<V>, texts: ReturnType<typeof useAsUnitTexts>) => ({
  modelValue: () => live.model.value as number | string | null | undefined,
  onCommit: commitTo(live),
  scale: () => live.scale,
  storageScale: () => live.precisionScale,
  locale: () => texts.formatLocale(),
  currency: () => live.currencyCode,
  prefix: () => live.prefix,
  suffix: () => live.suffix,
  readonly: () => live.readonly,
  onBlur: () => live.onBlur?.(),
});

function useNumberTextProps(
  number: Pick<DecimalInput, "editValue" | "onInput" | "onKeydown" | "onFocus" | "onBlur">,
): AsNumberInputProps {
  const { inputProps } = useAsTextInput(useTracked(number.editValue), (_text, event) =>
    number.onInput(event),
  );
  return {
    ...inputProps,
    onKeyDown: (event) => number.onKeydown(event.nativeEvent),
    onFocus: (event) => number.onFocus(event.nativeEvent),
    onBlur: number.onBlur,
  };
}

export interface UseAsDecimalOptions<V> extends UseAsNumberInputOptions<V> {
  /** How many decimals to show. Default: {@link precisionScale}, else 2. More, when the value has more. */
  scale?: number | undefined;
  /** How many decimals the database stores. */
  precisionScale?: number | undefined;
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
  const texts = useAsUnitTexts();
  const unit = useFieldUnit((live) => {
    const decimal = createDecimal(numberTextOf(live, texts));
    const { scale, decimalSeparator, groupSigns, parts, rawValue, displayValue } = decimal;
    const dual = createDualInput({
      scale: () => scale.value,
      decimalSeparator: () => decimalSeparator.value,
      thousandsSeparator: () => groupSigns.value,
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
  }, options);
  const { integer, decimal, ...shown } = useTracked(unit.shown);
  const { dual, integerRef, decimalRef } = unit;
  const integerInput = useAsTextInput(integer, (_text, event) => dual.onIntegerInput(event));
  const decimalInput = useAsTextInput(decimal, (_text, event) => dual.onDecimalInput(event));
  return {
    ...shown,
    integerProps: {
      ...integerInput.inputProps,
      ref: integerRef,
      onKeyDown: (event) => dual.onIntegerKeydown(event.nativeEvent),
      onPaste: (event) => dual.onIntegerPaste(event.nativeEvent),
      onFocus: (event) => dual.onIntegerFocus(event.nativeEvent),
      onBlur: (event) => dual.onBlurAll(event.nativeEvent),
    },
    decimalProps: {
      ...decimalInput.inputProps,
      ref: decimalRef,
      onKeyDown: (event) => dual.onDecimalKeydown(event.nativeEvent),
      onPaste: (event) => dual.onDecimalPaste(event.nativeEvent),
      onFocus: (event) => dual.onDecimalFocus(event.nativeEvent),
      onBlur: (event) => dual.onBlurAll(event.nativeEvent),
    },
  };
}

export interface UseAsDecimalInputReturn extends UseAsNumberInputReturn {
  /** How many decimals the input takes. */
  scale: number;
}

/**
 * A decimal edited in one text input: `<input {...useAsDecimalInput(props).inputProps} />`. No
 * digit is lost: a value kept as a string stays one, and an empty one becomes one. The arrow keys
 * step it by 1. Without focus the input shows the value as the locale writes it: `1,234.50`.
 */
export function useAsDecimalInput<V = number | string | null>(
  options: UseAsDecimalOptions<V>,
): UseAsDecimalInputReturn {
  const texts = useAsUnitTexts();
  const decimal = useFieldUnit((live) => createDecimalInput(numberTextOf(live, texts)), options);
  return { inputProps: useNumberTextProps(decimal), scale: useTracked(decimal.scale) };
}

export interface UseAsDateOptions<V> extends ValueProps<V> {
  kind: "date" | "datetime" | "time";
  /** What an emptied input writes. Default `undefined`. */
  emptiedValue?: unknown;
  /** The field: whether it stores a text or a timestamp. Without it the value it holds decides. */
  field?: { prop: TAtscriptAnnotatedType } | undefined;
}

export interface AsDateInputProps {
  type: CoreDate["inputType"];
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

export interface UseAsDateReturn {
  inputProps: AsDateInputProps;
}

/** A date, a date with a time, or a time: `<input {...useAsDate({ ...props, kind: "date" }).inputProps} />`. */
export function useAsDate<V = number | string | null>(
  options: UseAsDateOptions<V>,
): UseAsDateReturn {
  const { kind, field } = options;
  const date = useFieldUnit(
    (live) => ({
      ...createDateInput({
        kind,
        prop: field?.prop,
        modelValue: () => live.model.value as number | string | null | undefined,
        onCommit: commitTo(live),
      }),
      start: () => () => {},
    }),
    options,
    [kind, field?.prop],
  );
  return {
    inputProps: {
      type: date.inputType,
      value: useTracked(date.displayValue),
      onChange: (event) => date.setFromInput(event.currentTarget.value),
    },
  };
}
