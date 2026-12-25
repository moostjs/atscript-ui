import { vi } from "vitest";

/** The listeners on `targets` that were added and not removed. */
export function listenersOn(...targets: (Document | Window)[]) {
  const on = new Set<unknown>();
  for (const target of targets) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    vi.spyOn(target, "addEventListener").mockImplementation(((
      type: string,
      fn: never,
      options?: boolean | AddEventListenerOptions,
    ) => {
      on.add(fn);
      add(type, fn, true);
      if (typeof options === "object") {
        options.signal?.addEventListener("abort", () => target.removeEventListener(type, fn));
      }
    }) as never);
    vi.spyOn(target, "removeEventListener").mockImplementation(((type: string, fn: never) => {
      on.delete(fn);
      remove(type, fn, true);
    }) as never);
  }
  return on;
}
