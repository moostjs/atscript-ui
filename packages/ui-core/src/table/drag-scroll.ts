import type { Ref, Unit } from "../reactivity";
import { createAttachment } from "./attachment";
import { INTERACTIVE_SELECTOR } from "./nav-controller";
import { swallowClick } from "./pointer-drag";

/** These set their caret, or open, by the press itself. */
const TEXT_INPUT = "input, select, textarea, [contenteditable]";
/** A tap near it would remove a value. */
const REMOVE = ".as-filter-field-chip-remove";

/**
 * Pointer-drag horizontal scroll for a container. Listens for pointerdown on
 * the container, then attaches pointermove / pointerup / pointercancel to
 * `window` so drag stays smooth even when the pointer leaves the container
 * (including dragging over an input or outside the viewport). The click that ends a
 * drag comes to no element. Active while started.
 *
 * A press in it moves the focus only as the click comes: what the focus changes around
 * it would take the button away from under the pointer.
 *
 * Browsers give the click of a finger to the closest button: for the one that removes a chip it
 * counts only when the finger was on it, else it is a click on the container. And a vertical wheel
 * scrolls the page as soon as the container has no more to scroll that way.
 */
export function createDragScroll(el: Ref<HTMLElement | null>): Unit {
  let startX = 0;
  let startScroll = 0;
  let dragging = false;
  let pointerId: number | null = null;

  function onMove(e: PointerEvent) {
    if (pointerId !== e.pointerId || !el.value) return;
    const dx = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(dx) < 4) return;
      dragging = true;
      swallowClick();
    }
    el.value.scrollLeft = startScroll - dx;
    e.preventDefault();
  }

  function onUp(e: PointerEvent) {
    if (pointerId === e.pointerId) release();
  }

  function release() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    pointerId = null;
    dragging = false;
  }

  function onDown(e: PointerEvent) {
    const target = e.target as HTMLElement | null;
    if (!el.value || !target) return;
    // Same set the keyboard guard uses: a control inside a cell owns its own
    // pointer gestures (text selection, sliders, drag handles).
    if (target.closest(INTERACTIVE_SELECTOR)) return;
    if (e.button !== 0) return;
    startX = e.clientX;
    startScroll = el.value.scrollLeft;
    pointerId = e.pointerId;
    dragging = false;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function onMouseDown(e: MouseEvent) {
    if (e.button === 0 && !(e.target as Element).closest(TEXT_INPUT)) e.preventDefault();
  }

  // Where the finger is. Chromium moves the click, and the target of the touch itself, to the
  // closest button.
  let finger: Touch | undefined;
  function onTouchStart(e: TouchEvent) {
    finger = e.changedTouches[0];
  }
  // Comes before the `touchstart`, and without one for a mouse.
  function onPress() {
    finger = undefined;
  }

  function onClick(e: MouseEvent) {
    const target = e.target as Element;
    const remove = target.closest(REMOVE);
    // A click of the keyboard, a screen reader or a script has no finger (`detail` is 0).
    if (remove && finger && e.detail !== 0) {
      const root = remove.getRootNode() as Document | ShadowRoot;
      if (!remove.contains(root.elementFromPoint(finger.clientX, finger.clientY))) {
        e.preventDefault();
        e.stopPropagation();
        el.value?.click();
        return;
      }
    }
    // A dialog gives the focus back to the button that opened it.
    target.closest("button")?.focus();
  }

  // Convert vertical wheel to horizontal scroll; native horizontal wheel
  // (touchpad two-finger swipe) just scrolls the container directly. At the end
  // of the container, or with nothing to scroll, the wheel is the page's.
  function onWheel(e: WheelEvent) {
    const node = el.value;
    const dy = e.deltaY;
    if (!node || Math.abs(dy) <= Math.abs(e.deltaX)) return;
    const way = getComputedStyle(node).direction === "rtl" ? -1 : 1;
    const from = node.scrollLeft * way;
    // The real end may be a part of a pixel before the one by these rounded sizes. From there on
    // Chromium gives the wheel to the container, which has that part to go back, not to the page:
    // so stop a pixel before, also when a script went to the very end.
    const end = Math.max(node.scrollWidth - node.clientWidth - 1, 0);
    const to = Math.min(Math.max(from + dy, 0), end);
    if (to === from) return;
    node.scrollLeft = to * way;
    e.preventDefault();
  }

  return createAttachment(el, (node) => {
    node.addEventListener("pointerdown", onDown);
    node.addEventListener("mousedown", onMouseDown);
    node.addEventListener("click", onClick, true);
    node.addEventListener("wheel", onWheel, { passive: false });
    // The finger may be beside the container.
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    return () => {
      node.removeEventListener("pointerdown", onDown);
      node.removeEventListener("mousedown", onMouseDown);
      node.removeEventListener("click", onClick, true);
      node.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("touchstart", onTouchStart, true);
      release();
    };
  });
}
