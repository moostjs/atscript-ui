import { watch, type Ref, type Unit } from "../reactivity";
import { INTERACTIVE_SELECTOR } from "./nav-controller";

/**
 * Pointer-drag horizontal scroll for a container. Listens for pointerdown on
 * the container, then attaches pointermove / pointerup / pointercancel to
 * `window` so drag stays smooth even when the pointer leaves the container
 * (including dragging over an input or outside the viewport). Active while started.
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
    }
    el.value.scrollLeft = startScroll - dx;
    e.preventDefault();
  }

  function onUp(e: PointerEvent) {
    if (pointerId !== e.pointerId) return;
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

  // Convert vertical wheel to horizontal scroll; native horizontal wheel
  // (touchpad two-finger swipe) just scrolls the container directly.
  function onWheel(e: WheelEvent) {
    if (!el.value) return;
    const dx = e.deltaX;
    const dy = e.deltaY;
    if (Math.abs(dy) > Math.abs(dx)) {
      el.value.scrollLeft += dy;
      e.preventDefault();
    }
  }

  const attach = (node: HTMLElement) => {
    node.addEventListener("pointerdown", onDown);
    node.addEventListener("wheel", onWheel, { passive: false });
  };
  const detach = (node: HTMLElement) => {
    node.removeEventListener("pointerdown", onDown);
    node.removeEventListener("wheel", onWheel);
  };

  return {
    start() {
      let attached: HTMLElement | null = null;
      const stop = watch(
        el,
        (node) => {
          if (attached) detach(attached);
          if (node) attach(node);
          attached = node;
        },
        { immediate: true },
      );
      return () => {
        stop();
        if (attached) detach(attached);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        pointerId = null;
        dragging = false;
      };
    },
  };
}
