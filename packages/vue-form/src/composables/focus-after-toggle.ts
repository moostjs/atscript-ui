import { createBusyFocus, focusFirstAfter, focusNewFocusableAfter } from "@atscript/ui-core/form";
import { onMounted, onUnmounted, ref, type Ref } from "vue";

export { focusFirstAfter, focusNewFocusableAfter } from "@atscript/ui-core/form";

/**
 * Keep keyboard focus in `root` across a busy phase that makes it `inert` or
 * disables its controls (`createBusyFocus`), while the component is mounted.
 * Call it in a component's setup.
 */
export function useAsBusyFocus(
  root: () => HTMLElement | null | undefined,
  busy: () => boolean | undefined,
): void {
  const focus = createBusyFocus(root, busy);
  let stop: (() => void) | undefined;
  onMounted(() => (stop = focus.start()));
  onUnmounted(() => stop?.());
}

/** Sugar over `focusFirstAfter` scoped to a template ref. */
export function useAsFocusFirstAfter(onToggleOptional?: (enabled: boolean) => void): {
  rootRef: Ref<HTMLElement | null>;
  runAndFocus: (action: () => void, ticks?: number) => void;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
  enableOptional: () => void;
} {
  const rootRef = ref<HTMLElement | null>(null);
  const runAndFocus = (action: () => void, ticks = 1): void => {
    void focusFirstAfter(action, () => rootRef.value, ticks);
  };
  const runAndFocusNew = (action: () => void, ticks = 1): void => {
    void focusNewFocusableAfter(action, () => rootRef.value, ticks);
  };
  return {
    rootRef,
    runAndFocus,
    runAndFocusNew,
    enableOptional: () => runAndFocus(() => onToggleOptional?.(true)),
  };
}
