import { computed, ref, watch, type ComputedRef, type Ref, type Unit } from "../reactivity";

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

/** The height of the element in `el` while started; `0` without one. */
export function createElementHeight(
  el: Ref<HTMLElement | null>,
): Unit & { height: ComputedRef<number> } {
  const height = ref(0);
  const box = createAttachment(el, (node) => {
    const measure = () => {
      height.value = node.offsetHeight;
    };
    measure();
    const stop = observeSize(node, measure);
    return () => {
      stop();
      height.value = 0;
    };
  });
  return { height: computed(() => height.value), start: () => box.start() };
}
