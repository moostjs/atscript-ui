import { watch, type Ref, type Unit } from "../reactivity";

/** Hands the key presses of the page to `onKeydown` while `open` is true and the unit is started. */
export function createOpenShortcuts(
  open: Ref<boolean>,
  onKeydown: (event: KeyboardEvent) => void,
): Unit {
  return {
    start() {
      const remove = () => window.removeEventListener("keydown", onKeydown);
      const stop = watch(
        open,
        (isOpen, was) => {
          if (isOpen) window.addEventListener("keydown", onKeydown);
          else if (was) remove();
        },
        { immediate: true },
      );
      return () => {
        stop();
        if (typeof window !== "undefined") remove();
      };
    },
  };
}

/** Whether a modifier that makes a key a browser or system shortcut is held. */
export function hasCommandKey(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey || event.altKey;
}
