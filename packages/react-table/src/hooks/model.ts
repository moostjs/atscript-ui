import { useLayoutEffect, useState } from "react";
import { computed, shallowRef, type Ref } from "@atscript/ui-core/reactivity";
import { useLatest } from "./use-latest";

/**
 * A model of the table with an app's `value`, `defaultValue` and `onChange`. The table owns it:
 * another `value` is taken over, a change the app ignores stays. So a URL that is restored, for
 * example, changes several models in one go and needs no render of the app in between.
 */
export function useModel<T>(
  value: T | undefined,
  initial: () => T,
  onChange: ((value: T) => void) | undefined,
  same: (a: T, b: T) => boolean,
): Ref<T> {
  const report = useLatest(onChange);
  const [model] = useState(() => {
    const own = shallowRef(value ?? initial());
    let seen = value;
    return {
      ref: computed<T>({
        get: () => own.value,
        set(next) {
          if (Object.is(next, own.value)) return;
          own.value = next;
          report.current?.(next);
        },
      }),
      take(next: T | undefined) {
        // `sorters={[…]}` is another array with the same content at every render.
        if (next === undefined || (seen !== undefined && same(next, seen))) return;
        seen = next;
        if (!same(next, own.value)) own.value = next;
      },
    };
  });
  useLayoutEffect(() => model.take(value));
  return model.ref;
}
