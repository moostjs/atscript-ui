import { Client } from "@atscript/db-client";
import { vi } from "vitest";

/** Gives an element layout sizes (happy-dom has no layout). */
export function sized<T extends HTMLElement>(el: T, sizes: Partial<Record<LayoutKey, number>>): T {
  for (const key of Object.keys(sizes) as LayoutKey[]) {
    Object.defineProperty(el, key, { value: sizes[key], configurable: true });
  }
  return el;
}
type LayoutKey = "clientHeight" | "offsetHeight" | "scrollHeight" | "offsetWidth" | "clientWidth";

/** Sets an element's `top` and `height` on the screen. */
export function placed<T extends HTMLElement>(el: T, top: number, height: number): T {
  el.getBoundingClientRect = () => new DOMRect(0, top, 100, height);
  return el;
}

/** Replaces `ResizeObserver`: `resize(el, height)` reports a size, `observed` holds the watched elements. */
export function stubResizeObserver() {
  const observed = new Map<Element, (entries: unknown[]) => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private own = new Set<Element>();
      constructor(private report: (entries: unknown[]) => void) {}
      observe(el: Element) {
        this.own.add(el);
        observed.set(el, this.report);
      }
      disconnect() {
        for (const el of this.own) observed.delete(el);
      }
    },
  );
  return {
    observed,
    resize(el: Element, height = 0) {
      observed.get(el)?.([{ contentRect: { height } }]);
    },
  };
}

/** Replaces the frames: `frame()` runs what waits for the next one. */
export function stubFrames() {
  let next = 0;
  const waiting = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    waiting.set(++next, cb);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => waiting.delete(id));
  return {
    waiting,
    frame() {
      const now = [...waiting.values()];
      waiting.clear();
      for (const cb of now) cb(0);
    },
  };
}

/** Counts the listeners an element has now. */
export function countListeners(el: EventTarget) {
  const live = new Set<string>();
  let id = 0;
  const ids = new Map<unknown, number>();
  const keyOf = (type: string, fn: unknown) => {
    if (!ids.has(fn)) ids.set(fn, ++id);
    return `${type}:${ids.get(fn)}`;
  };
  const add = el.addEventListener.bind(el);
  const remove = el.removeEventListener.bind(el);
  el.addEventListener = function (type: string, fn: never, opts?: AddEventListenerOptions) {
    const key = keyOf(type, fn);
    live.add(key);
    opts?.signal?.addEventListener("abort", () => live.delete(key));
    add(type, fn, opts);
  } as never;
  el.removeEventListener = function (type: string, fn: never, opts?: EventListenerOptions) {
    live.delete(keyOf(type, fn));
    remove(type, fn, opts);
  } as never;
  return () => live.size;
}

/** What `@atscript/db-client` throws when nothing answers. */
export function noAnswer(message = "Failed to fetch"): Error {
  return Object.assign(new TypeError(message), { name: "TransportError", aborted: false });
}
/** `answer`, as the client gives it from its store on the device: the server gave it at `time`. */
export async function fromDevice<T extends object>(answer: T, time = 1): Promise<T> {
  const offline = { read: async () => ({ value: answer, fetchedAt: time }) };
  return (await new Client("/", { offline }).query()) as T;
}
/** What the browser says of the network. */
export function setBrowserOnline(isOnline: boolean): void {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => isOnline });
  window.dispatchEvent(new Event(isOnline ? "online" : "offline"));
}
/**
 * A finger comes down on `place`. As in Chromium, the events go to `target`, the closest button:
 * only their point says where the finger is.
 */
export function touch(target: Element, place: Element): void {
  const at = new DOMPoint(10, 20);
  document.elementFromPoint = (x, y) => (x === at.x && y === at.y ? place : null);
  target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }));
  const event = new Event("touchstart", { bubbles: true });
  target.dispatchEvent(
    Object.assign(event, { changedTouches: [{ clientX: at.x, clientY: at.y }] }),
  );
}
