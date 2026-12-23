import { ref, type Ref, type Unit } from "../reactivity";
import { createWatcher, startUnits } from "../units";

/** A menu below a button; while started, a press outside or Escape closes the open one. */
export interface Dropdown extends Unit {
  isOpen: Ref<boolean>;
  toggle: () => void;
  close: () => void;
  /** Runs `callback` and closes. */
  select: (callback: () => void) => void;
}

/** `container` holds the button and the menu. While `locked` the menu is closed. */
export function createDropdown(
  container: { readonly value: HTMLElement | null },
  locked: () => boolean = () => false,
): Dropdown {
  const isOpen = ref(false);

  function toggle() {
    isOpen.value = !isOpen.value && !locked();
  }

  function close() {
    isOpen.value = false;
  }

  function select(callback: () => void) {
    callback();
    close();
  }

  function onClickOutside(event: MouseEvent) {
    if (container.value && !container.value.contains(event.target as Node)) {
      close();
    }
  }

  // Escape closes the menu alone — not the dialog around it — and hands focus to its trigger.
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    event.preventDefault();
    close();
    container.value?.querySelector("button")?.focus();
  }

  // Only while the menu is open. Keys on the window: a dialog may listen on the document.
  function follow(open: boolean) {
    if (open) {
      document.addEventListener("click", onClickOutside, true);
      window.addEventListener("keydown", onKeydown, true);
    } else {
      stopListening();
    }
  }
  function stopListening() {
    document.removeEventListener("click", onClickOutside, true);
    window.removeEventListener("keydown", onKeydown, true);
  }
  const opening = createWatcher(isOpen, follow);
  const locking = createWatcher(locked, (isLocked) => isLocked && close(), { flush: "sync" });

  return {
    isOpen,
    toggle,
    close,
    select,
    start() {
      // Open since before the last stop.
      if (isOpen.value) follow(true);
      const stop = startUnits([opening, locking]);
      return () => {
        stop();
        stopListening();
      };
    },
  };
}
