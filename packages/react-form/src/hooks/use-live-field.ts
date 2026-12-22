import { useLayoutEffect, useState } from "react";
import { createLive } from "./use-tracked";

/** The value of a control, and what it calls to change it. */
export interface ValueProps<V> {
  value: V | undefined;
  onChange(this: void, value: V | undefined): void;
}

/** A value the core reads and writes. */
export interface Model<V> {
  value: V | undefined;
}

/**
 * The props of a control for a unit of the core (`useLive`), with its value as a `model`.
 *
 * A write is read back at once, and `onChange` told. Until the control renders again: then
 * `value` counts, also when the change was refused. Without this a unit would see what was just
 * typed one render late, and a formatted number would put the old text back into the input.
 */
export function useLiveField<V, P extends ValueProps<V>>(props: P): P & { model: Model<V> } {
  const [live] = useState(() => createLive(props, modelOf));
  useLayoutEffect(() => live.set(props));
  return live.props;
}

const modelOf = <V>(own: ValueProps<V>): { model: Model<V> } => ({
  model: {
    get value() {
      return own.value;
    },
    set value(value) {
      own.value = value;
      own.onChange(value);
    },
  },
});
