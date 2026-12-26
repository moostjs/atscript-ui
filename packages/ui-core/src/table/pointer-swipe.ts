import { stepTowards } from "./direction";
import { swallowClick } from "./pointer-drag";

/** The first px decide whether the finger goes to the side or the page scrolls. */
const DECIDE = 10;
/** To the side: so many times further than up or down. */
const SIDEWAYS = 1.5;
/** Released beyond this share of the width it steps, else it goes back. */
const SHARE = 0.4;
/** A quick one steps after a shorter way: px and ms. */
const QUICK = { way: 24, time: 250 };
const SNAP_MS = 160;

/** On what slides: as wide as one face. */
export const TRACK_ATTRIBUTE = "data-as-track";
const SWIPING = "data-as-swiping";
const SHIFT = "--as-swipe";

/** The control a finger has let go, while it slides to its place: the end of that. */
const snapping = new WeakMap<Element, () => void>();

/**
 * Follows a finger over a control that shows one value of several, from its `pointerdown`. What
 * stands beside the value comes in: to the left `onStep(1)`, to the right `onStep(-1)`, the other way
 * round on a page from right to left, after the control has slid there. It needs
 * `touch-action: pan-y`. While it slides it has `--as-swipe`, the way in px, and `data-as-swiping`,
 * which is `move`, or `snap` for the way to its place. The mouse does not swipe.
 */
export function followSwipe(down: PointerEvent, onStep: (by: -1 | 1) => void): void {
  if (down.pointerType === "mouse" || !down.isPrimary) return;
  const el = down.currentTarget as HTMLElement;
  snapping.get(el)?.();
  const width = (el.querySelector(`[${TRACK_ATTRIBUTE}]`) ?? el).clientWidth;
  const { pointerId, clientX, clientY, timeStamp } = down;
  const press = new AbortController();
  let isOn = false;
  let shift = 0;

  function show(state: "move" | "snap"): void {
    el.setAttribute(SWIPING, state);
    el.style.setProperty(SHIFT, `${shift}px`);
  }

  /** `side`: where the finger went; none: back to its place. */
  function snap(side?: "left" | "right"): void {
    shift = side ? (side === "left" ? -width : width) : 0;
    const by = side && stepTowards(side === "left" ? "right" : "left", el);
    show("snap");
    const finish = () => {
      clearTimeout(timer);
      snapping.delete(el);
      // Before the page is painted again the new value stands where the old one was.
      el.removeAttribute(SWIPING);
      el.style.removeProperty(SHIFT);
      if (by) onStep(by);
    };
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(finish, SNAP_MS);
    snapping.set(el, finish);
    if (isStill) finish();
  }

  const listen = (type: string, handler: (event: PointerEvent) => void) =>
    window.addEventListener(
      type,
      (event) => {
        if ((event as PointerEvent).pointerId === pointerId) handler(event as PointerEvent);
      },
      { capture: true, signal: press.signal },
    );

  listen("pointermove", (event) => {
    const dx = event.clientX - clientX;
    const dy = event.clientY - clientY;
    if (!isOn) {
      if (Math.hypot(dx, dy) < DECIDE) return;
      // The page's, until the finger is lifted.
      if (Math.abs(dx) < SIDEWAYS * Math.abs(dy)) return press.abort();
      isOn = true;
      swallowClick();
    }
    shift = Math.max(-width, Math.min(width, dx));
    show("move");
  });
  listen("pointerup", ({ timeStamp: now }) => {
    press.abort();
    if (!isOn) return;
    const way = Math.abs(shift);
    const isQuick = way > QUICK.way && now - timeStamp < QUICK.time;
    snap(isQuick || way > width * SHARE ? (shift < 0 ? "left" : "right") : undefined);
  });
  listen("pointercancel", () => {
    press.abort();
    if (isOn) snap();
  });
}
