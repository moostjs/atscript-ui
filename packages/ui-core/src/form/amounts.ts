import {
  isFieldReadonly,
  setByPath,
  visitRefAmounts,
  withDigits,
  type FormDef,
  type FormFieldDef,
} from "@atscript/ui";
import type { TFnScope } from "@atscript/ui-fns";
import { toRaw, type Unit } from "../reactivity";
import { createWatcher } from "../units";

/** An amount the form has written, as the currency beside it has other digits now. */
export interface RescaledAmount {
  path: string;
  value: unknown;
}

export interface FormAmounts extends Unit {
  /** Writes those whose currency has changed since the last call, or since the form's watch. */
  settle: () => RescaledAmount[];
}

/**
 * Keeps the amounts of a form when their currency changes (`@db.amount.minor.ref`): the data holds
 * the smallest unit, so 19.99 € → ¥ makes 19 of the stored 1999, cut as a typed one. It
 * follows the data and not the inputs, so an amount in a closed section is kept too.
 *
 * Only for a currency changed in the object that holds the amount. An object the form has
 * not seen (a record or a row that was loaded) is as it is stored, and so is an amount that comes
 * with its currency. A read-only amount follows its number.
 */
export function createFormAmounts(opts: {
  def: () => FormDef;
  data: () => Record<string, unknown>;
  scopeOf: (value: unknown) => TFnScope;
  /** Told of those the watch has written; {@link FormAmounts.settle} returns its own. */
  onRescaled: (amounts: RescaledAmount[]) => void;
}): FormAmounts {
  /** What was last seen of each amount, by its object: the digits last known for it. */
  const seen = new WeakMap<object, Map<string, { digits: number; value: unknown }>>();

  const isReadonly = (field: FormFieldDef, value: unknown) =>
    isFieldReadonly(field, opts.scopeOf(value));

  function settle(): RescaledAmount[] {
    const written: RescaledAmount[] = [];
    const data = opts.data();
    visitRefAmounts(opts.def(), data, (amount) => {
      const { field, path, key, value, digits } = amount;
      const holder = toRaw(amount.holder);
      let known = seen.get(holder);
      if (!known) seen.set(holder, (known = new Map()));
      const before = known.get(key);
      const isSame = before !== undefined && Object.is(before.value, value);
      if (digits === undefined) {
        // No currency for now: the next one is compared with the last.
        if (!isSame) known.delete(key);
        return;
      }
      let now = value;
      if (isSame && before.digits !== digits && !isReadonly(field, value)) {
        now = withDigits(amount, before.digits, digits);
        if (!Object.is(now, value)) written.push({ path, value: now });
      }
      known.set(key, { digits, value: now });
    });
    for (const { path, value } of written) setByPath(data, path, value);
    return written;
  }

  // What it reads is all that matters: any change of it is looked at.
  const watcher = createWatcher(
    () => {
      const read: unknown[] = [];
      visitRefAmounts(opts.def(), opts.data(), ({ value, digits }) => read.push(value, digits));
      return read;
    },
    () => {
      const written = settle();
      if (written.length > 0) opts.onRescaled(written);
    },
  );
  return {
    settle,
    start() {
      settle();
      return watcher.start();
    },
  };
}
