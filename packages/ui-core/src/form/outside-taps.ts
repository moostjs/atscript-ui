import type { Unit } from "../reactivity";

/** What Reka marks each popup and dialog with. */
const LAYER = "[data-dismissable-layer]";
/** A real `click` has come by then. */
const CLICK_MS = 100;

let users = 0;
let isOutside = false;
let waiting: ReturnType<typeof setTimeout> | undefined;

function onDown({ pointerType, isPrimary, target }: PointerEvent): void {
  clearTimeout(waiting);
  isOutside =
    pointerType === "touch" &&
    isPrimary &&
    document.querySelector(LAYER) !== null &&
    !(target as Element).closest?.(LAYER);
}
function onUp(): void {
  if (!isOutside) return;
  isOutside = false;
  // On the document, where Reka listens: nothing on the page is clicked.
  waiting = setTimeout(() => document.dispatchEvent(new MouseEvent("click")), CLICK_MS);
}
/** The finger scrolls. */
function onCancel(): void {
  isOutside = false;
}
const onClick = () => clearTimeout(waiting);

const LISTENERS = [
  ["pointerdown", onDown],
  ["pointerup", onUp],
  ["pointercancel", onCancel],
  ["click", onClick],
] as const;

/**
 * Closes the popups and dialogs of Reka by a tap beside them in WebKit, so on an iPhone: Reka waits
 * for the `click` of the tap, and WebKit makes none where there is nothing to click. While started,
 * Reka gets one. Any number of components may start it.
 */
export const outsideTaps: Unit = {
  start() {
    if (++users === 1) {
      for (const [type, listener] of LISTENERS) {
        window.addEventListener(type, listener as EventListener, true);
      }
    }
    return () => {
      if (--users > 0) return;
      clearTimeout(waiting);
      for (const [type, listener] of LISTENERS) {
        window.removeEventListener(type, listener as EventListener, true);
      }
    };
  },
};
