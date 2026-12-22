import { createEditingHold, type EditingHold } from "@atscript/ui-core/form";
import { inject, onBeforeUnmount, provide, ref, type InjectionKey, type Ref } from "vue";

/**
 * Where the input rows of a container report that focus is in them (`createEditingHold`).
 * Internal — not exported from the package barrel.
 */
const EDITING_HOLD_KEY: InjectionKey<Ref<boolean> | undefined> = Symbol("atui.editing-hold");

/**
 * For a container that swaps its editor for a placeholder (AsUnion): whether
 * an input row below it has focus, fed by the {@link useEditingHold} rows.
 */
export function provideEditingHold(): Ref<boolean> {
  const editing = ref(false);
  provide(EDITING_HOLD_KEY, editing);
  return editing;
}

/**
 * Focus tracking for an input row (bind `onFocusin` / `onFocusout` on it), mirrored into the
 * closest {@link provideEditingHold}. Consumed: a row inside another row's subtree does not
 * report to the container.
 */
export function useEditingHold(): EditingHold {
  const container = inject(EDITING_HOLD_KEY, undefined);
  provide(EDITING_HOLD_KEY, undefined);
  const hold = createEditingHold(container);
  onBeforeUnmount(hold.start());
  return hold;
}
