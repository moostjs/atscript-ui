import { watch } from "../reactivity";
import type { QuickView } from "./quick-view";
import { closeSoon, stayOpen } from "./quick-view-name";

/** Narrower than this it comes from below and covers the page. The styles say the same. */
export const NARROW = "(max-width: 639.9px)";
/** From the name to the window, and from the window to the edge of the page, in px. */
const GAP = 6;
const EDGE = 8;
/** The text of the window begins about where the name begins. */
const INDENT = 14;

const TABBABLE = "a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])";

/** What cuts off an element when it scrolls. */
function clippersOf(el: Element): Element[] {
  const found: Element[] = [];
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
    if (/auto|scroll|hidden|clip/.test(getComputedStyle(at).overflow)) found.push(at);
  }
  return found;
}

const overlap = (a: DOMRect, b: DOMRect) =>
  a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right;

/**
 * What the window of a quick view does while it is on the page: `el` is a `<dialog popover="manual"
 * tabindex="-1">`, there for one record. It stands beside the name, or below 640 px comes from below
 * over the page; takes the focus and gives it back; closes by Escape, a press outside, Tab beyond
 * its end, and when the name leaves the table. Returns what stops it.
 */
export function runQuickViewWindow(
  el: HTMLDialogElement,
  view: Pick<QuickView, "content" | "close">,
): () => void {
  const anchor = view.content.value?.anchor;
  const query = typeof matchMedia === "function" ? matchMedia(NARROW) : undefined;
  const isNarrow = query?.matches ?? false;
  const clippers = anchor ? clippersOf(anchor) : [];
  /** A press outside: the focus stays where the user pressed. */
  let isAway = false;
  let isOver = false;

  function place(): void {
    if (isNarrow || !anchor || isOver) return;
    const name = anchor.getBoundingClientRect();
    const page = document.documentElement;
    const [width, height] = [page.clientWidth, window.innerHeight];
    const isShown =
      name.bottom >= 0 &&
      name.top <= height &&
      clippers.every((clipper) => overlap(name, clipper.getBoundingClientRect()));
    if (!anchor.isConnected || !isShown) {
      view.close();
      return;
    }
    const { offsetWidth: w, offsetHeight: h } = el;
    const below = name.bottom + GAP;
    const above = name.top - GAP - h;
    const isBelow = below + h <= height - EDGE || above < EDGE;
    const isRtl = getComputedStyle(anchor).direction === "rtl";
    const start = isRtl ? name.right - w + INDENT : name.left - INDENT;
    Object.assign(el.style, {
      margin: "0",
      right: "auto",
      bottom: "auto",
      left: `${Math.max(EDGE, Math.min(width - w - EDGE, start))}px`,
      top: `${isBelow ? Math.max(EDGE, Math.min(below, height - h - EDGE)) : above}px`,
    });
  }

  // Both stand above everything, also above a dialog around the table that cuts off what is in it.
  function show(): void {
    if (isNarrow) el.showModal();
    else if (el.showPopover) {
      // The types of Vue do not know the attribute: a window of the app may be without it.
      el.popover ??= "manual";
      el.showPopover();
    } else el.show();
  }
  function hide(): void {
    if (el.open) el.close();
    else if (el.isConnected) el.hidePopover?.();
  }

  const takeFocus = () => el.focus({ preventScroll: true });
  const isInside = (target: EventTarget | null) => target instanceof Node && el.contains(target);

  const onPointerdown = ({ target }: PointerEvent) => {
    if (isInside(target) || (target instanceof Node && anchor?.contains(target))) return;
    isAway = true;
    view.close();
  };
  function leaveWithFocus(): void {
    const active = document.activeElement;
    if (isOver || !active || active === document.body || isInside(active)) return;
    isAway = true;
    view.close();
  }
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      // A dialog around the table stays open.
      event.preventDefault();
      event.stopImmediatePropagation();
      view.close();
      return;
    }
    // Over the whole page the browser keeps the focus in the window.
    if (event.key !== "Tab" || isNarrow || !isInside(document.activeElement)) return;
    const stops = [...el.querySelectorAll<HTMLElement>(TABBABLE)];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey ? at > 0 : at !== stops.length - 1) {
      // Safari's Tab leaves out buttons and links, so it can go out from anywhere.
      setTimeout(leaveWithFocus);
      return;
    }
    // The browser goes on from the name, which has the focus again; back it stays on it.
    if (event.shiftKey) event.preventDefault();
    view.close();
  };
  const onScroll = ({ target }: Event) => {
    if (!isInside(target)) place();
  };
  /** The dark page behind the window belongs to the window for the browser. */
  const onBackdrop = (event: MouseEvent) => {
    if (event.target !== el || event.detail === 0) return;
    const { top, bottom, left, right } = el.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (y < top || y > bottom || x < left || x > right) view.close();
  };
  const onCancel = (event: Event) => {
    event.preventDefault();
    view.close();
  };
  const onPointerleave = ({ pointerType }: PointerEvent) => {
    if (pointerType === "mouse" && view.content.value?.byHover) closeSoon(view);
  };

  show();
  place();
  if (!view.content.value?.byHover) takeFocus();

  const listeners = new AbortController();
  const { signal } = listeners;
  const early = { signal, capture: true };
  if (isNarrow) el.addEventListener("click", onBackdrop, { signal });
  else {
    window.addEventListener("pointerdown", onPointerdown, early);
    window.addEventListener("scroll", onScroll, { ...early, passive: true });
    window.addEventListener("resize", place, { signal });
  }
  window.addEventListener("keydown", onKeydown, early);
  el.addEventListener("cancel", onCancel, { signal });
  el.addEventListener("pointerenter", stayOpen, { signal });
  el.addEventListener("pointerleave", onPointerleave, { signal });
  // Turned, or made wide: it would stand as the other kind.
  query?.addEventListener("change", view.close, { signal });
  const resized = typeof ResizeObserver === "function" ? new ResizeObserver(place) : undefined;
  resized?.observe(el);

  const stopWatch = watch(
    view.content,
    (shown, before) => {
      if (shown && shown.anchor === anchor) {
        if (before?.byHover && !shown.byHover) takeFocus();
        return;
      }
      isOver = true;
      // Still on the page: the frameworks take it out later.
      const active = document.activeElement;
      // In Safari a press on the name gives the focus to what is around it: the table, or the page.
      const hasFocus = isInside(active) || (!before?.byHover && active?.contains(anchor ?? null));
      hide();
      if (hasFocus && !isAway) anchor?.focus({ preventScroll: true });
    },
    { flush: "sync" },
  );

  return () => {
    stopWatch();
    resized?.disconnect();
    listeners.abort();
    if (!isOver) hide();
  };
}
