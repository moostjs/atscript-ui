import {
  loadValueHelpTexts,
  onValueHelpTexts,
  readValueHelpTexts,
  valueHelpKey,
  valueHelpText,
  type ClientFactory,
  type UiTexts,
  type ValueHelpInfo,
  type ValueHelpTextOptions,
  type ValueText,
} from "@atscript/ui";
import { shallowRef, type ShallowRef } from "../reactivity";

/**
 * Per binding (`valueHelpKey`): bumped when its texts arrive, and every one
 * when the cache is dropped — so only the views of that binding read again.
 */
const arrivals = new Map<string, ShallowRef<number>>();
let subscribed = false;

function trackArrivals(info: ValueHelpInfo): void {
  if (!subscribed) {
    subscribed = true;
    onValueHelpTexts((binding) => {
      if (binding === undefined) for (const counter of arrivals.values()) counter.value++;
      else {
        const counter = arrivals.get(binding);
        if (counter) counter.value++;
      }
    });
  }
  const binding = valueHelpKey(info);
  let counter = arrivals.get(binding);
  if (!counter) arrivals.set(binding, (counter = shallowRef(0)));
  void counter.value;
}

export interface UseValueHelpTextsReturn {
  /**
   * The dictionary text of a code in `field` — a column or a form field bound
   * by `valueHelpInfo` (`valueHelpText`) — read in the app's UI locale through
   * the host's client factory; `undefined` for an unbound one. Reactive: a
   * computed or a render that calls it runs again when the binding's texts
   * arrive. `opts.peek`: only a text already read, asking nothing (a value
   * still being typed).
   */
  text: (
    field: { valueHelpInfo?: ValueHelpInfo },
    value: unknown,
    opts?: Pick<ValueHelpTextOptions, "peek">,
  ) => ValueText | undefined;
  /** Loads the texts of `values` in one batched read (`loadValueHelpTexts`); never rejects. */
  load: (info: ValueHelpInfo, values: Iterable<unknown>) => Promise<void>;
  /** {@link load} that rejects when a text could not be read (`readValueHelpTexts`). */
  read: (info: ValueHelpInfo, values: Iterable<unknown>) => Promise<void>;
}

/**
 * The texts of codes bound to a dictionary, read in the locale of `texts` (the
 * app's UI texts) — a table's or a form's root wires them once and hands them
 * to its parts. `clientFactory`: the host's (a table's or a form's), so texts
 * are read the way its pickers search.
 */
export function createValueHelpTexts(
  texts: UiTexts,
  clientFactory?: ClientFactory,
): UseValueHelpTextsReturn {
  const options = { texts, clientFactory };
  const peekOptions = { ...options, peek: true };
  return {
    text: ({ valueHelpInfo }, value, opts) => {
      if (!valueHelpInfo) return undefined;
      trackArrivals(valueHelpInfo);
      return valueHelpText(valueHelpInfo, value, opts?.peek ? peekOptions : options);
    },
    load: (info, values) => loadValueHelpTexts(info, values, options),
    read: (info, values) => readValueHelpTexts(info, values, options),
  };
}
