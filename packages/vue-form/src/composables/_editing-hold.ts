import {
  createEditingHold,
  createTypingHold,
  type EditingHold,
  type TypingHold,
} from "@atscript/ui-core/form";
import { inject, onScopeDispose, provide, ref, type InjectionKey, type Ref } from "vue";

/**
 * Where the input rows of a container report that focus is in them (`createEditingHold`).
 * Internal — not exported from the package barrel.
 */
const EDITING_HOLD_KEY: InjectionKey<Ref<boolean> | undefined> = Symbol("atui.editing-hold");

/**
 * For a container that swaps its editor for a placeholder (`useAsUnion`): whether the user is in
 * an input below it, fed by {@link useEditingHold} and {@link useTypingHold}.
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
  onScopeDispose(hold.start());
  return hold;
}

/** The same for a field with markup of the app, by what its component writes and when it is left. */
export function useTypingHold(): TypingHold {
  const hold = createTypingHold(inject(EDITING_HOLD_KEY, undefined));
  onScopeDispose(hold.start());
  return hold;
}
