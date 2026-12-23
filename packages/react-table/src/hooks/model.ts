import { useLayoutEffect, useState } from "react";
import { copyOf } from "@atscript/react-form/internal";
import { computed, shallowRef, type Ref } from "@atscript/ui-core/reactivity";
import { createEchoes } from "@atscript/ui-core/table";
import { useLatest } from "./use-latest";

/**
 * A model of the table with an app's `value`, `defaultValue` and `onChange`. The table owns it:
 * another `value` is taken over, a change the app ignores stays. So a URL that is restored, for
 * example, changes several models in one go and needs no render of the app in between. An older value
 * the table told of, which arrives while a newer one is on its way, is not taken over.
 *
 * What comes in and what goes out are copies: an app may edit its own before it makes a new one of
 * it, and the table compares what it had with what it gets.
 */
export function useModel<T>(
  value: T | undefined,
  /** Of the first render. */
  initial: T,
  onChange: ((value: T) => void) | undefined,
  same: (a: T, b: T) => boolean,
  copy: (value: T) => T = copyOf,
): Ref<T> {
  const report = useLatest(onChange);
  const [model] = useState(() => {
    const own = shallowRef(copy(initial));
    let seen = value === undefined ? value : copy(value);
    const echoes = createEchoes(same);
    return {
      ref: computed<T>({
        get: () => own.value,
        set(next) {
          if (Object.is(next, own.value)) return;
          own.value = next;
          if (seen !== undefined) echoes.sent(next);
          report.current?.(copy(next));
        },
      }),
      take(next: T | undefined) {
        // `sorters={[…]}` is another array with the same content at every render.
        if (next === undefined || (seen !== undefined && same(next, seen))) return;
        seen = copy(next);
        if (echoes.isLate(seen)) return;
        if (!same(seen, own.value)) own.value = seen;
      },
    };
  });
  useLayoutEffect(() => model.take(value));
  return model.ref;
}
