import { swallowClick } from "./pointer-drag";

/** On a text that may be cut off. A value is said in its place. */
const NAME = "[data-as-name]";
/** On what the name belongs to: a row, a chip, a header. */
const BOX = "[data-as-name-box]";
const GRIP = "[data-as-grip]";
/** Its window is open, and has the whole of the name: a quick view. */
const OPENED = "[aria-haspopup=dialog][aria-expanded=true]";
const CONTROL =
  "button, a[href], input, select, textarea, [role=button], [role=option], [role^=menuitem]";

const HOVER_MS = 250;
const HOLD_MS = 450;
/** A finger that goes further is no long tap, in px. */
const HOLD_WAY = 9;
/** Between the bubble and the name, and the edges of the window. */
const GAP = 6;
const EDGE = 8;

/** Whether a text does not fit, by its width or by its lines. */
export const isCutOff = (el: Element): boolean =>
  el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2;

/** The shortened name an event is about. */
function nameAt(target: EventTarget | null, by: "mouse" | "focus" | "finger"): Element | undefined {
  if (!(target instanceof Element)) return undefined;
  const control = target.closest(CONTROL);
  const inControl = control?.querySelector(NAME);
  let name = target.closest(NAME) ?? inControl;
  if (!name && by !== "mouse") {
    // A finger that rests on another button means that one.
    if (by === "finger" && control && !control.matches(GRIP)) return undefined;
    name = target.closest(BOX)?.querySelector(NAME);
  }
  return name && isCutOff(name) && !name.closest(OPENED) ? name : undefined;
}

let users = 0;
let stop = () => {};

/**
 * Shows the whole of a name that is cut off in a bubble (`as-name-bubble`): below a mouse that
 * rests, at the focus of the keyboard and at a long tap. One for the page, however often it is
 * called. Returns the stop.
 */
export function followFullNames(): () => void {
  if (typeof document === "undefined") return () => {};
  if (users++ === 0) stop = follow();
  let isStopped = false;
  return () => {
    if (isStopped) return;
    isStopped = true;
    if (--users === 0) stop();
  };
}

function follow(): () => void {
  const bubble = document.createElement("div");
  bubble.className = "as-name-bubble";
  // The page has the name in full for a screen reader.
  bubble.setAttribute("aria-hidden", "true");
  const listeners = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The name shown, and whether the keyboard has asked for it. */
  let shown: { name: Element; byKey: boolean } | undefined;
  /** The name the mouse rests on, or that is shown for it. */
  let hovered: Element | undefined;
  let finger: { id: number; x: number; y: number } | undefined;
  let mouseAt = "";
  /** Where the mouse was pressed last. */
  let pressedAt = "";

  function place(name: Element): void {
    const rect = name.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = bubble;
    const left = Math.max(EDGE, Math.min(window.innerWidth - width - EDGE, rect.left));
    const above = rect.top - height - GAP;
    bubble.style.left = `${left}px`;
    bubble.style.top = `${above >= GAP ? above : rect.bottom + GAP}px`;
  }
  function show(name: Element, byKey: boolean): void {
    shown = { name, byKey };
    bubble.textContent = name.getAttribute("data-as-name") || name.textContent!.trim();
    // What is in the top layer covers all of the page.
    (name.closest("dialog[open], [popover]") ?? document.body).append(bubble);
    place(name);
  }
  function hide(): void {
    clearTimeout(timer);
    bubble.remove();
    shown = undefined;
    hovered = undefined;
  }

  function listen<K extends keyof DocumentEventMap>(
    type: K,
    handler: (event: DocumentEventMap[K]) => void,
  ): void {
    document.addEventListener(type, handler, { capture: true, signal: listeners.signal });
  }

  listen("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    const at = `${event.clientX},${event.clientY}`;
    // The page moving under a mouse that rests is no hover.
    const rests = at === mouseAt;
    mouseAt = at;
    // Nor is a button that is another element since the press on it.
    if (event.buttons || at === pressedAt || (rests && shown?.byKey)) return;
    const name = nameAt(event.target, "mouse");
    if (name === hovered && (name || shown?.byKey)) return;
    hide();
    hovered = name;
    if (name) timer = setTimeout(() => show(name, false), HOVER_MS);
  });
  listen("pointerout", ({ relatedTarget }) => {
    if (!relatedTarget && !shown?.byKey) hide();
  });
  listen("focusin", ({ target }) => {
    if (!(target as Element).matches(":focus-visible")) return;
    const name = nameAt(target, "focus");
    hide();
    if (name) show(name, true);
  });
  listen("focusout", hide);
  listen("keydown", ({ key }) => {
    if (key === "Escape") hide();
  });
  listen("scroll", () => {
    // The focus itself may scroll.
    if (shown?.byKey && shown.name.isConnected) place(shown.name);
    else hide();
  });

  listen("pointerdown", (event) => {
    hide();
    finger = undefined;
    pressedAt = event.pointerType === "mouse" ? `${event.clientX},${event.clientY}` : "";
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    const name = nameAt(event.target, "finger");
    if (!name) return;
    finger = { id: event.pointerId, x: event.clientX, y: event.clientY };
    timer = setTimeout(() => {
      show(name, false);
      swallowClick();
    }, HOLD_MS);
  });
  listen("pointermove", (event) => {
    if (event.pointerType === "mouse") {
      mouseAt = `${event.clientX},${event.clientY}`;
      // A press that moves is a drag.
      if (event.buttons) hide();
    }
    if (finger?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - finger.x, event.clientY - finger.y) > HOLD_WAY) lift();
  });
  function lift(): void {
    if (!finger) return;
    finger = undefined;
    hide();
  }
  listen("pointerup", ({ pointerId }) => {
    if (finger?.id === pointerId) lift();
  });
  listen("pointercancel", ({ pointerId }) => {
    if (finger?.id === pointerId) lift();
  });
  // Of the browser, at a long tap.
  for (const type of ["contextmenu", "selectstart"] as const) {
    listen(type, (event) => {
      if (finger) event.preventDefault();
    });
  }

  return () => {
    listeners.abort();
    hide();
  };
}
