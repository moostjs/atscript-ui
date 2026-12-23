import type { Unit } from "@atscript/ui-core/reactivity";
import { createLive, useUnitOf } from "./use-tracked";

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
 * `useUnit` for the props of a control: `create` gets its value as a `model` too.
 *
 * A write is read back at once, and `onChange` told. Until the control renders again: then
 * `value` counts, also when the change was refused. Without this a unit would see what was just
 * typed one render late, and a formatted number would put the old text back into the input.
 */
export function useFieldUnit<U extends Unit, V, P extends ValueProps<V>>(
  create: (live: P & { model: Model<V> }) => U,
  props: P,
  deps?: readonly unknown[],
): U {
  return useUnitOf(liveField<V, P>, create, props, deps);
}

const liveField = <V, P extends ValueProps<V>>(props: P) =>
  createLive<P, { model: Model<V> }>(props, modelOf);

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
