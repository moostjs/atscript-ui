import { useLayoutEffect, useState } from "react";
import { computed, shallowRef, type Ref } from "@atscript/ui-core/reactivity";
import { createEchoes } from "@atscript/ui-core/table";
import { useLatest } from "./use-latest";

/**
 * A model of the table with an app's `value`, `defaultValue` and `onChange`. The table owns it:
 * another `value` is taken over, a change the app ignores stays. So a URL that is restored, for
 * example, changes several models in one go and needs no render of the app in between. An older value
 * the table told of, which arrives while a newer one is on its way, is not taken over.
 */
export function useModel<T>(
  value: T | undefined,
  /** Of the first render. */
  initial: T,
  onChange: ((value: T) => void) | undefined,
  same: (a: T, b: T) => boolean,
): Ref<T> {
  const report = useLatest(onChange);
  const [model] = useState(() => {
    const own = shallowRef(initial);
    let seen = value;
    const echoes = createEchoes(same);
    return {
      ref: computed<T>({
        get: () => own.value,
        set(next) {
          if (Object.is(next, own.value)) return;
          own.value = next;
          if (seen !== undefined) echoes.sent(next);
          report.current?.(next);
        },
      }),
      take(next: T | undefined) {
        // `sorters={[…]}` is another array with the same content at every render.
        if (next === undefined || (seen !== undefined && same(next, seen))) return;
        seen = next;
        if (echoes.isLate(next)) return;
        if (!same(next, own.value)) own.value = next;
      },
    };
  });
  useLayoutEffect(() => model.take(value));
  return model.ref;
}
