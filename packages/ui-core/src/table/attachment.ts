import { watch, type Ref, type Unit } from "../reactivity";

/**
 * Runs `attach` on the element in `el` while started; what it returns undoes it when the element
 * is replaced or removed, and at the stop.
 */
export function createAttachment(
  el: Ref<HTMLElement | null>,
  attach: (node: HTMLElement) => () => void,
): Unit {
  return {
    start() {
      let detach: (() => void) | undefined;
      const stop = watch(
        el,
        (node) => {
          detach?.();
          detach = node ? attach(node) : undefined;
        },
        { immediate: true, flush: "post" },
      );
      return () => {
        stop();
        detach?.();
      };
    },
  };
}

/** Calls `onResize` when `node` gets another size, and once for the size it has. */
export function observeSize(
  node: HTMLElement,
  onResize: (content: DOMRectReadOnly) => void,
): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  const observer = new ResizeObserver((entries) =>
    onResize(entries[entries.length - 1]!.contentRect),
  );
  observer.observe(node);
  return () => observer.disconnect();
}
