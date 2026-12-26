import { useCallback, useLayoutEffect, useRef } from "react";
import { hasNoFocus } from "./as-popover";

interface Loaded {
  loading: boolean;
  error: Error | null;
  refresh: () => void;
}

/**
 * For a button "Try again", which goes away when it has helped: the focus goes to `placeOf()` then,
 * unless the user has gone on meanwhile. Returns what the button does.
 */
export function useRetryFocus(
  { loading, error, refresh }: Loaded,
  placeOf: () => HTMLElement | null | undefined,
): () => void {
  const isPressed = useRef(false);
  const place = useRef(placeOf);
  useLayoutEffect(() => {
    place.current = placeOf;
  });
  useLayoutEffect(() => {
    if (loading) return;
    if (isPressed.current && !error && hasNoFocus()) giveFocus(place.current());
    isPressed.current = false;
  }, [loading, error]);
  return useCallback(() => {
    isPressed.current = true;
    refresh();
  }, [refresh]);
}

/** Also to an element that takes none by itself: it can have it for as long as it has it. */
function giveFocus(element: HTMLElement | null | undefined): void {
  if (!element) return;
  if (!element.matches("button, [tabindex]")) {
    element.tabIndex = -1;
    element.addEventListener("blur", () => element.removeAttribute("tabindex"), { once: true });
  }
  element.focus({ preventScroll: true });
}
