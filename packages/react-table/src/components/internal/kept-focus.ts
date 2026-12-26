import { useLayoutEffect, useState } from "react";
import { hasNoFocus } from "./as-popover";

/** The button "Try again", else the point of a chart that the Tab key reaches. */
const NEXT = "[role=alert] button, [role=option][tabindex='0']";

/**
 * When a render of the calling component takes out the element with the focus, as it does with the
 * button "Try again", the focus goes to what came in its place, else to the element with the
 * returned `ref`. Without this it would fall to the page.
 */
export function useKeptFocus(): (root: HTMLElement | null) => (() => void) | undefined {
  const [{ ref, keep }] = useState(createKeptFocus);
  useLayoutEffect(keep);
  return ref;
}

function createKeptFocus() {
  let root: HTMLElement | null = null;
  let focused: Element | null = null;
  function onFocusIn({ target }: FocusEvent) {
    focused = target as Element;
  }
  function onFocusOut({ target }: FocusEvent) {
    // An element that is taken out may say so too: that is what `keep` is for.
    queueMicrotask(() => {
      if (focused === target && focused?.isConnected) focused = null;
    });
  }
  return {
    ref(this: void, element: HTMLElement | null) {
      if (!element) return undefined;
      root = element;
      element.addEventListener("focusin", onFocusIn);
      element.addEventListener("focusout", onFocusOut);
      return () => {
        if (root === element) root = null;
        element.removeEventListener("focusin", onFocusIn);
        element.removeEventListener("focusout", onFocusOut);
      };
    },
    keep(this: void) {
      if (!focused || focused.isConnected) return;
      focused = null;
      // Later: a chart whose points are replaced keeps the focus among them by itself.
      queueMicrotask(() => {
        if (root && hasNoFocus()) giveFocus(root);
      });
    },
  };
}

function giveFocus(root: HTMLElement): void {
  const next = root.querySelector<HTMLElement>(NEXT);
  if (!next && !root.hasAttribute("tabindex")) {
    // For this once: a click on it is not to take the focus.
    root.tabIndex = -1;
    root.addEventListener("blur", () => root.removeAttribute("tabindex"), { once: true });
  }
  (next ?? root).focus({ preventScroll: true });
}
