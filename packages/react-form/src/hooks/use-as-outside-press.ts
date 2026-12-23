import { useEffect } from "react";
import { useLatest } from "./use-latest";

/**
 * Calls `close` for a press outside while `open`, and ends the press there: a popover or a dialog
 * of Radix around the list would close too, with what was typed in it.
 */
export function useAsOutsidePress(
  open: boolean,
  isInside: (target: EventTarget | null) => boolean,
  close: () => void,
): void {
  const latest = useLatest({ isInside, close });
  useEffect(() => {
    if (!open) return undefined;
    function onPress(event: PointerEvent) {
      const { isInside, close } = latest.current;
      if (isInside(event.target)) return;
      event.stopPropagation();
      close();
    }
    // On the window: before the listeners Radix has on the document.
    window.addEventListener("pointerdown", onPress, true);
    return () => window.removeEventListener("pointerdown", onPress, true);
  }, [open, latest]);
}
