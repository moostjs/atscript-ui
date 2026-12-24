import {
  createDecimal,
  createDecimalInput,
  type DecimalInputOptions,
  type UseAsDecimalOptions,
  type UseAsDecimalReturn,
} from "@atscript/ui-core/form";
import { computed, type ComputedRef } from "vue";
import { useLocaleOr } from "./use-as-locale";

export type { UseAsDecimalOptions, UseAsDecimalReturn } from "@atscript/ui-core/form";

/**
 * Reactive composable for decimal-typed inputs (the `AsDecimal` SFC and
 * customer swaps built against `TAsComponentProps`).
 *
 * Currency-agnostic: the SFC owns prefix/suffix render concerns and
 * resolves the effective scale via the `scale` prop set by AsField. This
 * composable just operates on the model with the scale given to it.
 *
 * Storage shape is preserved on commit — string `modelValue` commits a
 * string padded to `storageScale`; number `modelValue` commits a number.
 * A stored digit is never cut: a value with more digits than `scale` shows
 * and edits with them, up to `storageScale` when one is set (as a table cell
 * shows it). A `scale` that shrinks below the model's precision while the
 * model stays (a switch to a currency with fewer digits) re-rounds +
 * re-commits it; a new model arriving with it (a load) is kept.
 */
export function useAsDecimal(opts: UseAsDecimalOptions): UseAsDecimalReturn {
  const decimal = createDecimal({ ...opts, locale: useLocaleOr(opts.locale) });
  decimal.start();
  return decimal;
}

export interface UseAsDecimalInputOptions extends DecimalInputOptions {}

/** For `<input type="text" v-bind="inputProps" />`. */
export interface AsDecimalInputProps {
  /** The text as typed while it is edited, else the value as the locale writes it: `1,234.50`. */
  value: string;
  onInput: (event: Event) => void;
  onKeydown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: () => void;
}

export interface UseAsDecimalInputReturn extends UseAsDecimalReturn {
  inputProps: ComputedRef<AsDecimalInputProps>;
}

/**
 * {@link useAsDecimal} with the props of one text input for the whole decimal:
 * `<input type="text" v-bind="inputProps" />`. What the user types stays as typed (`10.` on the
 * way to `10.7`) until focus leaves; digits past the scale are left out, and the arrow keys step
 * the value by 1.
 */
export function useAsDecimalInput(opts: UseAsDecimalInputOptions): UseAsDecimalInputReturn {
  const decimal = createDecimalInput({ ...opts, locale: useLocaleOr(opts.locale) });
  decimal.start();
  const { editValue, onInput, onKeydown, onFocus, onBlur } = decimal;
  return {
    ...decimal,
    inputProps: computed(() => ({ value: editValue.value, onInput, onKeydown, onFocus, onBlur })),
  };
}
