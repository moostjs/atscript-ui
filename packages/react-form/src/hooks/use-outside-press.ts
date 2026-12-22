import { useEffect, useEffectEvent } from "react";

/**
 * Calls `close` for a press outside, and ends the press there: Radix gives one press to every
 * open layer, so it would close the popover or the dialog around the list too, with what was
 * typed in it.
 */
export function useOutsidePress(
  open: boolean,
  isInside: (target: EventTarget | null) => boolean,
  close: () => void,
): void {
  const onPress = useEffectEvent((event: PointerEvent) => {
    if (isInside(event.target)) return;
    event.stopPropagation();
    close();
  });
  useEffect(() => {
    if (!open) return undefined;
    // On the window: before the listeners Radix has on the document.
    const listen = (event: PointerEvent) => onPress(event);
    window.addEventListener("pointerdown", listen, true);
    return () => window.removeEventListener("pointerdown", listen, true);
  }, [open]);
}
