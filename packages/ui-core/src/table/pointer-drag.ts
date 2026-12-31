import { onceReleased } from "../form/press";

/** How far the pointer goes before the press is a drag, in px. */
const DRAG_DISTANCE = 4;

/** The press that goes on does more than a click: the click at its end is none for the page. */
export function swallowClick(): void {
  const click = new AbortController();
  window.addEventListener(
    "click",
    (event) => {
      // Of the keyboard, or of a script.
      if (event.detail === 0) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal: click.signal },
  );
  // The next press has a click of its own, and on a busy page it comes before the timer of the release.
  window.addEventListener("pointerdown", ({ isPrimary }) => isPrimary && click.abort(), {
    capture: true,
    signal: click.signal,
  });
  onceReleased(() => click.abort());
}

export interface PointerDragOptions {
  /** The pointer is over this place of the window: when the drag starts, and at each move. */
  onMove: (x: number, y: number) => void;
  /** Released, at the place of the last `onMove`. */
  onDrop: () => void;
  /** After `onDrop`, or in its place for a drag that was cancelled. */
  onEnd: () => void;
}

/**
 * Follows a press of the mouse, the pen or a finger as a drag, from its `pointerdown`. The browser's
 * own drag and drop does not exist for a finger. The element pressed needs `touch-action: none`, or
 * the browser scrolls and cancels.
 *
 * Escape, `pointercancel` and a second finger cancel it, and so does the returned function. A press
 * that does not move that far calls nothing.
 */
export function followPointerDrag(down: PointerEvent, options: PointerDragOptions): () => void {
  const { pointerId, clientX, clientY } = down;
  const target = down.target as Element;
  const press = new AbortController();
  let dragging = false;

  function listen<K extends keyof WindowEventMap>(
    type: K,
    handler: (event: WindowEventMap[K]) => void,
  ) {
    window.addEventListener(type, handler, { capture: true, signal: press.signal });
  }

  function end() {
    if (press.signal.aborted) return;
    press.abort();
    if (dragging) options.onEnd();
  }

  function start() {
    dragging = true;
    // The pointer stays with the element: nothing it moves over reacts, and the cursor does not change.
    if (target.isConnected) target.setPointerCapture?.(pointerId);
    swallowClick();
  }

  // Neither a text selection nor a focus, and no mouse events of a finger.
  down.preventDefault();
  listen("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    if (!dragging) {
      if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < DRAG_DISTANCE) return;
      start();
    }
    options.onMove(event.clientX, event.clientY);
  });
  listen("pointerup", (event) => {
    if (event.pointerId !== pointerId) return;
    if (dragging) {
      options.onMove(event.clientX, event.clientY);
      options.onDrop();
    }
    end();
  });
  listen("pointercancel", (event) => {
    if (event.pointerId === pointerId) end();
  });
  // Another finger, or the next press after a release the page was not told of.
  listen("pointerdown", end);
  // The menu of a long press.
  listen("contextmenu", (event) => event.preventDefault());
  listen("keydown", (event) => {
    if (event.key !== "Escape" || !dragging) return;
    // Not for the dialog around it.
    event.preventDefault();
    event.stopImmediatePropagation();
    end();
  });
  return end;
}

/** Width of the zone at an edge in which a list scrolls, in px, and its share of a small list. */
const EDGE = 48;
const EDGE_SHARE = 0.25;
/** At the edge and beyond it, in px a second. */
const TOP_SPEED = 720;

/**
 * Scrolls `box` while a dragged row is near one of its two edges along `axis`, the faster the
 * nearer. Tell it where the pointer is on this axis with `moveTo`. A drag that starts in such a zone
 * scrolls only once it goes towards the edge, from `start`.
 */
export function createEdgeScroll(box: HTMLElement, start: number, axis: "x" | "y" = "y") {
  const side = axis === "y" ? "scrollTop" : "scrollLeft";
  let speed = 0;
  let frame = 0;
  let last: number | undefined;
  /** Less than a pixel: `scrollTop` would drop it. */
  let rest = 0;

  function step(now: number) {
    // The first frame has no time to go by; a slow one is no leap.
    const passed = last === undefined ? 0 : Math.min(now - last, 50);
    last = now;
    rest += (speed * passed) / 1000;
    const pixels = Math.trunc(rest);
    rest -= pixels;
    if (pixels !== 0) box[side] += pixels;
    frame = requestAnimationFrame(step);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = undefined;
    rest = 0;
  }

  return {
    moveTo(at: number) {
      const rect = box.getBoundingClientRect();
      const [low, high] = axis === "y" ? [rect.top, rect.bottom] : [rect.left, rect.right];
      const zone = Math.min(EDGE, (high - low) * EDGE_SHARE);
      /** 0 outside of the zone, 1 at the edge. */
      const near = (distance: number) => Math.min(Math.max(1 - distance / zone, 0), 1);
      const back = at < start ? near(at - low) : 0;
      const on = at > start ? near(high - at) : 0;
      speed = (on - back) * TOP_SPEED;
      if (speed === 0) stop();
      else if (frame === 0) frame = requestAnimationFrame(step);
    },
    stop,
  };
}
