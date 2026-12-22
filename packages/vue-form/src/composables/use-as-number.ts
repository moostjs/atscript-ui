import {
  createNumber,
  type UseAsNumberOptions,
  type UseAsNumberReturn,
} from "@atscript/ui-core/form";
import { useLocaleOr } from "./use-as-locale";

export type { UseAsNumberOptions, UseAsNumberReturn } from "@atscript/ui-core/form";

/**
 * Reactive composable for a number in a single input: currency-agnostic,
 * scale-agnostic, just a plain number with the prefix / suffix chrome owned
 * by the component.
 *
 * Commit shape is always a `number` (or `null` for empty input).
 * atscript `number` fields are primitive `number` in the model — there
 * is no precision-preservation reason to ship a string the way decimals
 * do.
 */
export function useAsNumber(opts: UseAsNumberOptions): UseAsNumberReturn {
  return createNumber({ ...opts, locale: useLocaleOr(opts.locale) });
}
