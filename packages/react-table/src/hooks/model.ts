import { useLayoutEffect, useState } from "react";
import { copyOf } from "@atscript/react-form/internal";
import { shallowRef, type Ref } from "@atscript/ui-core/reactivity";
import { createModel } from "@atscript/ui-core/table";
import { useLatest } from "./use-latest";

/** A model of the table (`createModel`) with an app's `value`, `defaultValue` and `onChange`. */
export function useModel<T>(
  value: T | undefined,
  /** Of the first render. */
  initial: T,
  onChange: ((value: T) => void) | undefined,
  same: (a: T, b: T) => boolean,
  copy: (value: T) => T = copyOf,
): Ref<T> {
  const report = useLatest(onChange);
  const [model] = useState(() =>
    createModel(shallowRef(copy(initial)) as Ref<T>, value, {
      same,
      copy,
      tell: (next) => report.current?.(next),
    }),
  );
  useLayoutEffect(() => model.take(value));
  return model.ref;
}
